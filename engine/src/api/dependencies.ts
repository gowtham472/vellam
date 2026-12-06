import { randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { PublishCommand, SNSClient, SubscribeCommand } from '@aws-sdk/client-sns';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { fetchPhotoJudgement, type ClefConfig } from '../sources/clef.ts';
import { fetchEnsemble, fetchForecast, fetchForecastHistory, fetchReplay, fetchSeaLevel, fetchTerrain } from '../sources/open-meteo.ts';
import { fetchCatchment } from '../sources/terrain-tiles.ts';
import { fetchNearbyWater } from '../sources/overpass.ts';
import { fetchReservoirs } from '../sources/reservoirs.ts';
import { DynamoRepository } from './repository.ts';
import type { ServiceDependencies } from '../ports.ts';
import { CircuitBreaker, guarded } from '../sources/resilience.ts';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`${name} is not set`);
  return value;
}

/**
 * Reads the Cloudflare account and token from Parameter Store on first use and keeps them
 * for the life of the function instance. A failed read is not kept, so a parameter added
 * later is picked up without a redeploy.
 */
function clefConfigLoader(): () => Promise<ClefConfig> {
  const ssm = new SSMClient({});
  let loaded: Promise<ClefConfig> | undefined;
  const read = async (name: string): Promise<string> => {
    const result = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
    const value = result.Parameter?.Value;
    if (value === undefined || value === '') throw new Error(`Parameter ${name} is empty`);
    return value;
  };
  return () => {
    loaded ??= Promise.all([read(requiredEnv('CLOUDFLARE_ACCOUNT_PARAMETER')), read(requiredEnv('CLOUDFLARE_TOKEN_PARAMETER'))]).then(
      ([accountId, token]) => ({ accountId, token }),
      (error: unknown) => {
        loaded = undefined;
        throw error;
      },
    );
    return loaded;
  };
}

/**
 * Reads the ward console's access key from Parameter Store, kept for the life of the
 * instance. A missing parameter means the console is not set up, which it then says.
 */
function secretLoader(variable: string, label: string): () => Promise<string | undefined> {
  const ssm = new SSMClient({});
  let loaded: Promise<string | undefined> | undefined;
  return () => {
    const name = process.env[variable];
    if (name === undefined || name === '') return Promise.resolve(undefined);
    loaded ??= ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true })).then(
      (result) => result.Parameter?.Value,
      (error: unknown) => {
        loaded = undefined;
        console.error(`The ${label} could not be read`, { error });
        return undefined;
      },
    );
    return loaded;
  };
}

/** The dependencies every Lambda function runs with: DynamoDB, SNS and the live sources. */
export function awsDependencies(options: { pauseMs?: number } = {}): ServiceDependencies {
  const sns = new SNSClient({});
  const topicArn = requiredEnv('ALERT_TOPIC_ARN');
  const pauseMs = options.pauseMs;
  const clefConfig = clefConfigLoader();
  // One breaker per service, shared by every call to it, so one outage is learnt once.
  // Open-Meteo's endpoints fail independently: a slow ensemble must not block the forecast.
  const forecast = new CircuitBreaker('Open-Meteo forecast');
  const archive = new CircuitBreaker('Open-Meteo archive');
  const elevation = new CircuitBreaker('Open-Meteo elevation');
  const ensemble = new CircuitBreaker('Open-Meteo ensemble');
  const marine = new CircuitBreaker('Open-Meteo marine');
  const tiles = new CircuitBreaker('Terrain tiles');
  const overpass = new CircuitBreaker('Overpass');
  const bulletin = new CircuitBreaker('Reservoir bulletin');
  const workersAi = new CircuitBreaker('Photo model');
  return {
    repository: new DynamoRepository(DynamoDBDocumentClient.from(new DynamoDBClient({})), requiredEnv('TABLE_NAME')),
    fetchForecast: guarded(forecast, fetchForecast),
    fetchReplay: guarded(archive, fetchReplay),
    fetchTerrain: guarded(elevation, fetchTerrain),
    fetchCatchment: guarded(tiles, fetchCatchment),
    fetchEnsemble: guarded(ensemble, fetchEnsemble),
    fetchSeaLevel: guarded(marine, fetchSeaLevel),
    fetchNearbyWater: guarded(overpass, fetchNearbyWater),
    judgePhoto: guarded(workersAi, async (photo) => fetchPhotoJudgement(await clefConfig(), photo)),
    fetchForecastHistory: guarded(archive, fetchForecastHistory),
    fetchReservoirs: guarded(bulletin, fetchReservoirs),
    publishAlert: async (topic, subject, message) => {
      await sns.send(
        new PublishCommand({
          TopicArn: topicArn,
          // SNS limits an email subject to 100 characters.
          Subject: subject.slice(0, 100),
          Message: message,
          MessageAttributes: { place: { DataType: 'String', StringValue: topic } },
        }),
      );
    },
    // One SNS topic carries every alert. Each subscription filters on the `place`
    // attribute, so an address receives city alerts and its own street's, nobody else's.
    subscribeToAlerts: async (email, streetKey) => {
      try {
        await sns.send(
          new SubscribeCommand({
            TopicArn: topicArn,
            Protocol: 'email',
            Endpoint: email,
            Attributes: { FilterPolicy: JSON.stringify({ place: streetKey === undefined ? ['CITY'] : ['CITY', streetKey] }) },
          }),
        );
        return true;
      } catch (error) {
        // SNS refuses a second subscription for the same address with a different filter.
        if (error instanceof Error && error.name === 'InvalidParameterException') return false;
        throw error;
      }
    },
    subscribeToTopics: async (email, topics) => {
      try {
        await sns.send(
          new SubscribeCommand({ TopicArn: topicArn, Protocol: 'email', Endpoint: email, Attributes: { FilterPolicy: JSON.stringify({ place: topics }) } }),
        );
        return true;
      } catch (error) {
        if (error instanceof Error && error.name === 'InvalidParameterException') return false;
        throw error;
      }
    },
    wardKey: secretLoader('WARD_KEY_PARAMETER', 'ward key'),
    smsGatewayKey: secretLoader('SMS_GATEWAY_KEY_PARAMETER', 'SMS gateway key'),
    meshGatewayKey: secretLoader('MESH_GATEWAY_KEY_PARAMETER', 'mesh gateway key'),
    ...(process.env['PUBLIC_URL'] === undefined ? {} : { publicUrl: process.env['PUBLIC_URL'] }),
    ...(pauseMs === undefined ? {} : { pause: () => new Promise<void>((resolve) => setTimeout(resolve, pauseMs)) }),
    // One JSON line per assessment in CloudWatch: the decision log, searchable with Logs Insights.
    logDecision: (record) => {
      console.log(JSON.stringify({ event: 'assessment', ...record }));
    },
    now: () => new Date(),
    newId: () => randomUUID(),
  };
}

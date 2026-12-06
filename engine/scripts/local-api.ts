/**
 * Runs the API on http://localhost:8787 with an in-memory store and the real weather and
 * terrain sources, so the dashboard can be developed without an AWS account.
 */
import { randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs';
import { createServer } from 'node:http';
import { MemoryRepository } from '../src/api/repository.ts';
import { routeRequest, type ApiRequest, type ApiResponse } from '../src/api/router.ts';
import { assessPlace, buildSnapshot, listPlaces } from '../src/api/service.ts';
import type { ServiceDependencies } from '../src/ports.ts';
import { fetchEnsemble, fetchForecast, fetchForecastHistory, fetchReplay, fetchSeaLevel, fetchTerrain } from '../src/sources/open-meteo.ts';
import { fetchCatchment } from '../src/sources/terrain-tiles.ts';
import { fetchNearbyWater } from '../src/sources/overpass.ts';
import { fetchReservoirs } from '../src/sources/reservoirs.ts';

const PORT = Number(process.env['VELLAM_API_PORT'] ?? 8787);

const deps: ServiceDependencies = {
  repository: new MemoryRepository(),
  fetchForecast,
  fetchReplay,
  fetchTerrain,
  fetchCatchment,
  fetchEnsemble,
  fetchSeaLevel,
  fetchNearbyWater,
  fetchForecastHistory,
  fetchReservoirs,
  // No email is sent locally: alerts and check-in prompts are printed instead.
  publishAlert: (topic, subject, message) => {
    console.log(`[email to ${topic}] ${subject}
${message}`);
    return Promise.resolve();
  },
  subscribeToTopics: (email, topics) => {
    console.log(`[subscribed ${email} to ${topics.join(', ')}]`);
    return Promise.resolve(true);
  },
  // The console needs a key here as on AWS; set VELLAM_WARD_KEY to open it locally.
  wardKey: () => Promise.resolve(process.env['VELLAM_WARD_KEY']),
  // Set VELLAM_SMS_KEY to try the SMS gateway endpoint locally.
  smsGatewayKey: () => Promise.resolve(process.env['VELLAM_SMS_KEY']),
  // Set VELLAM_MESH_KEY to accept the LoRa gateway (gateway/) locally.
  meshGatewayKey: () => Promise.resolve(process.env['VELLAM_MESH_KEY']),
  publicUrl: 'http://localhost:5183',
  // The decision log, one JSON line per assessment, beside the server rather than in the console.
  logDecision: (record) => {
    appendFile(new URL('../decisions.local.jsonl', import.meta.url), `${JSON.stringify(record)}
`, () => undefined);
  },
  now: () => new Date(),
  newId: () => randomUUID(),
};

/**
 * On AWS a scheduled job builds the city snapshot the map opens with. Locally there is no
 * schedule, so the server builds it at start: it assesses every place a few at a time to
 * warm the caches, then builds the snapshot from them. A storm replay is built the first
 * time it is asked for.
 */
// The Open-Meteo queue paces the calls; this only keeps a few places in progress at once.
const WARM_AT_ONCE = 3;
let snapshotReady: Promise<unknown> | undefined;

async function warmUp(): Promise<void> {
  const started = Date.now();
  const places = listPlaces();
  for (let i = 0; i < places.length; i += WARM_AT_ONCE) {
    await Promise.allSettled(places.slice(i, i + WARM_AT_ONCE).map((place) => assessPlace(deps, { lat: place.lat, lon: place.lon }, undefined, false)));
  }
  const snapshot = await buildSnapshot(deps);
  console.log(`City snapshot ready: ${String(snapshot.places.length)} places in ${String(Math.round((Date.now() - started) / 1000))} s`);
}

const replays = new Map<string, Promise<unknown>>();

async function localRoute(request: ApiRequest): Promise<ApiResponse> {
  const first = await routeRequest(deps, request);
  if (request.method !== 'GET' || request.path !== '/city' || first.status !== 404) return first;
  const date = request.query['date'];
  if (date === undefined) {
    await snapshotReady;
  } else {
    if (!replays.has(date)) replays.set(date, buildSnapshot(deps, date).catch((error: unknown) => console.error('Replay failed', error)));
    await replays.get(date);
  }
  return routeRequest(deps, request);
}

createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://localhost:${String(PORT)}`);
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    const headers = {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,x-ward-key,x-sos-token,x-gateway-key,x-team-token',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
    };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers).end();
      return;
    }
    void localRoute({
      method: request.method ?? 'GET',
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, Array.isArray(value) ? value[0] : value])),
      ...(chunks.length === 0 ? {} : { body: Buffer.concat(chunks).toString() }),
    }).then((result) => {
      response.writeHead(result.status, { ...headers, ...result.headers }).end(JSON.stringify(result.body));
    });
  });
}).listen(PORT, () => {
  console.log(`Vellam API on http://localhost:${String(PORT)}`);
  snapshotReady = warmUp().catch((error: unknown) => console.error('City snapshot failed', error));
});

/**
 * Runs the API on http://localhost:8787 with an in-memory store and the real weather and
 * terrain sources, so the dashboard can be developed without an AWS account.
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { MemoryRepository } from '../src/api/repository.ts';
import { routeRequest } from '../src/api/router.ts';
import type { ServiceDependencies } from '../src/ports.ts';
import { fetchEnsemble, fetchForecast, fetchForecastHistory, fetchReplay, fetchSeaLevel, fetchTerrain } from '../src/sources/open-meteo.ts';
import { fetchCatchment } from '../src/sources/terrain-tiles.ts';
import { fetchNearbyWater } from '../src/sources/overpass.ts';
import { fetchReservoirs } from '../src/sources/reservoirs.ts';

const PORT = 8787;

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
  now: () => new Date(),
  newId: () => randomUUID(),
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://localhost:${String(PORT)}`);
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    const headers = {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,x-ward-key,x-sos-token,x-gateway-key',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
    };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers).end();
      return;
    }
    void routeRequest(deps, {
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
});

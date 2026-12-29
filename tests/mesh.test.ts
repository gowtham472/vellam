/** The LoRa mesh path: relay intake, acknowledgements, heartbeats and status back to the sender. */
import { describe, expect, it } from 'vitest';
import { MemoryRepository } from '../engine/src/api/repository.ts';
import { routeRequest } from '../engine/src/api/router.ts';
import { meshText, MESH_TEXT_LIMIT } from '../engine/src/features/mesh.ts';
import type { ServiceDependencies } from '../engine/src/ports.ts';

const MESH_KEY = 'mesh-secret';
const WARD_KEY = 'ward-secret';
const CODE = 'VL1 #lora-made-id-1 13.04180,80.23410 D4 P3 C1 E0 X0 FR B40';

function dependencies(clock: { now: Date }): ServiceDependencies & { repository: MemoryRepository } {
  let id = 0;
  return {
    repository: new MemoryRepository(),
    fetchForecast: () => Promise.reject(new Error('unused')),
    fetchReplay: () => Promise.reject(new Error('unused')),
    fetchTerrain: () => Promise.reject(new Error('unused')),
    fetchForecastHistory: () => Promise.resolve([]),
    fetchReservoirs: () => Promise.resolve({ asOn: '2026-10-09', readings: [] }),
    meshGatewayKey: () => Promise.resolve(MESH_KEY),
    wardKey: () => Promise.resolve(WARD_KEY),
    now: () => clock.now,
    newId: () => `token-${String((id += 1))}`,
  } as ServiceDependencies & { repository: MemoryRepository };
}

const post = (deps: ServiceDependencies, path: string, body: unknown, key = MESH_KEY) =>
  routeRequest(deps, { method: 'POST', path, query: {}, headers: { 'x-gateway-key': key, 'x-ward-key': WARD_KEY }, body: JSON.stringify(body) });

describe('LoRa relay', () => {
  it('takes an SOS heard on the mesh, keeps the radio path, and answers with an acknowledgement for the radio', async () => {
    const deps = dependencies({ now: new Date('2026-12-06T20:00:00Z') });
    const response = await post(deps, '/mesh/relay', { gatewayId: 'velachery-roof', from: '!A1B2C3D4', text: CODE, rssi: -112, snr: -7.5, hops: 2 });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ accepted: true, id: 'lora-made-id-1', priority: 'P1' });
    expect((response.body as { reply: string }).reply).toContain('VL OK #lora-made-id-1 P1');
    expect((response.body as { reply: string }).reply).toContain('Saved by server. No team confirmed.');
    expect(deps.repository.sos.get('lora-made-id-1')).toMatchObject({
      channel: 'LORA',
      meshNode: '!a1b2c3d4',
      radio: { gatewayId: 'velachery-roof', node: '!a1b2c3d4', rssi: -112, snr: -7.5, hops: 2 },
    });
  });

  it('counts a request heard by two gateways once', async () => {
    const deps = dependencies({ now: new Date('2026-12-06T20:00:00Z') });
    await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: CODE });
    await post(deps, '/mesh/relay', { gatewayId: 'gw-two', from: '!a1b2c3d4', text: CODE });
    expect(deps.repository.sos.size).toBe(1);
  });

  it('ignores chat on the channel, explains a broken code, and refuses a wrong key', async () => {
    const deps = dependencies({ now: new Date('2026-12-06T20:00:00Z') });
    expect((await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: 'hello everyone' })).body).toEqual({ accepted: false, reply: '' });
    const broken = await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: 'VL1 #lora-made-id-1 nowhere' });
    expect(broken.body).toMatchObject({ accepted: false });
    expect((broken.body as { reply: string }).reply).toContain('could not read');
    expect((await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: CODE }, 'wrong')).status).toBe(401);
  });
});

describe('gateway heartbeat', () => {
  it('records the gateway and sends status changes back to the node that asked', async () => {
    const clock = { now: new Date('2026-12-06T20:00:00Z') };
    const deps = dependencies(clock);
    await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: CODE });
    const first = await post(deps, '/mesh/heartbeat', { gatewayId: 'gw-one', name: 'Velachery roof', lat: 12.98, lon: 80.22, queued: 0, nodesHeard: 14, radioConnected: true });
    expect(first.body).toMatchObject({ updates: [] });

    clock.now = new Date('2026-12-06T20:05:00Z');
    await post(deps, '/sos/lora-made-id-1/status', { status: 'EN_ROUTE', note: 'Boat team, 20 min' });
    const second = await post(deps, '/mesh/heartbeat', { gatewayId: 'gw-one', since: '2026-12-06T20:00:00.000Z' });
    expect(second.body).toMatchObject({
      updates: [{ id: 'lora-made-id-1', node: '!a1b2c3d4', revision: 2, text: 'VL #lora-made-id-1 P1: TEAM ON THE WAY. Boat team, 20 min' }],
    });

    const otherGateway = await post(deps, '/mesh/heartbeat', { gatewayId: 'gw-two' });
    expect(otherGateway.body).toMatchObject({ updates: [] });
    const retry = await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d4', text: CODE });
    expect((retry.body as { reply: string }).reply).toContain('TEAM ON THE WAY');
    const unrelated = await post(deps, '/mesh/relay', { gatewayId: 'gw-one', from: '!a1b2c3d5', text: CODE });
    expect(unrelated.body).toMatchObject({ accepted: false });
    expect((unrelated.body as { reply: string }).reply).not.toContain('Boat team');
  });

  it('shows the ward console which gateways are up', async () => {
    const clock = { now: new Date('2026-12-06T20:00:00Z') };
    const deps = dependencies(clock);
    await post(deps, '/mesh/heartbeat', { gatewayId: 'gw-old', name: 'Old' });
    clock.now = new Date('2026-12-06T20:10:00Z');
    await post(deps, '/mesh/heartbeat', { gatewayId: 'gw-new', name: 'New', queued: 3, radioConnected: true });
    const listed = await routeRequest(deps, { method: 'GET', path: '/mesh/gateways', query: {}, headers: { 'x-ward-key': WARD_KEY } });
    expect(listed.body).toMatchObject({
      gateways: [
        { id: 'gw-new', online: true, queued: 3, radioConnected: true },
        { id: 'gw-old', online: false, secondsSinceSeen: 600 },
      ],
    });
  });
});

describe('mesh text', () => {
  it('fits one radio message in plain ASCII', () => {
    const text = meshText(`VL ${'é'.repeat(10)} ${'x'.repeat(400)}`);
    expect(text.length).toBeLessThanOrEqual(MESH_TEXT_LIMIT);
    expect(/^[\x20-\x7E]*$/.test(text)).toBe(true);
  });
});

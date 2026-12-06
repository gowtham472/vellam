/** Rescue dispatch: grouping requests into jobs, assigning a team, and the team's own updates. */
import { describe, expect, it } from 'vitest';
import { groupRequests } from '../engine/src/core/dispatch.ts';
import { triage, type SosFacts, type SosForRescuer } from '../engine/src/core/triage.ts';
import { MemoryRepository } from '../engine/src/api/repository.ts';
import { routeRequest } from '../engine/src/api/router.ts';
import type { ServiceDependencies } from '../engine/src/ports.ts';

const WARD = 'ward-secret';

function request(id: string, lat: number, lon: number, facts: Partial<SosFacts>, minutesWaiting = 5): SosForRescuer {
  const full: SosFacts = { depth: 'KNEE', rising: false, people: 2, children: 0, elderly: 0, disabled: 0, medical: false, injured: false, canMoveUp: true, ...facts };
  return {
    id,
    point: { lat, lon },
    facts: full,
    triage: triage(full),
    channel: 'APP',
    status: 'OPEN',
    createdAt: '2026-12-07T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
    revision: 1,
    minutesWaiting,
  };
}

describe('grouping requests into team jobs', () => {
  it('puts nearby requests in one job, most urgent first, within one trip', () => {
    const groups = groupRequests([
      request('far-away-01', 13.1, 80.3, { depth: 'ANKLE' }),
      request('near-roof-01', 13.0, 80.2, { depth: 'ROOF', people: 3 }),
      request('near-knee-01', 13.002, 80.2, { people: 4 }),
      request('near-knee-02', 13.003, 80.201, { people: 4 }),
      request('near-knee-03', 13.004, 80.2, { people: 4 }),
    ]);
    expect(groups[0]).toMatchObject({ priority: 'P1', requestIds: ['near-roof-01', 'near-knee-01', 'near-knee-02'], people: 11 });
    // The third knee-deep request would take the boat past 12 people: it waits for the next team.
    expect(groups.map((group) => group.requestIds)).toContainEqual(['near-knee-03']);
    expect(groups.map((group) => group.requestIds)).toContainEqual(['far-away-01']);
  });

  it('never groups a request that already has a team', () => {
    const assigned = { ...request('assigned-01', 13, 80.2, {}), team: { name: 'Boat 1', token: 't', assignedAt: 'x' } };
    expect(groupRequests([assigned])).toEqual([]);
  });
});

function dependencies(): ServiceDependencies & { repository: MemoryRepository } {
  let id = 0;
  return {
    repository: new MemoryRepository(),
    fetchForecast: () => Promise.reject(new Error('unused')),
    fetchReplay: () => Promise.reject(new Error('unused')),
    fetchTerrain: () => Promise.reject(new Error('unused')),
    fetchForecastHistory: () => Promise.resolve([]),
    fetchReservoirs: () => Promise.resolve({ asOn: '2026-12-07', readings: [] }),
    wardKey: () => Promise.resolve(WARD),
    now: () => new Date('2026-12-07T01:00:00Z'),
    newId: () => `token-${String((id += 1))}`,
  } as ServiceDependencies & { repository: MemoryRepository };
}

const post = (deps: ServiceDependencies, path: string, body: unknown, headers: Record<string, string>) =>
  routeRequest(deps, { method: 'POST', path, query: {}, headers, body: JSON.stringify(body) });

describe('assigning a team', () => {
  it('assigns, tells the sender, and lets only that team mark the people rescued', async () => {
    const deps = dependencies();
    await post(deps, '/sos', { id: 'request-aaa-1', lat: 13.0, lon: 80.2, depth: 'WAIST', people: 3 }, {});
    await post(deps, '/sos', { id: 'request-bbb-2', lat: 13.002, lon: 80.2, depth: 'KNEE', people: 2 }, {});

    const groups = await routeRequest(deps, { method: 'GET', path: '/sos/groups', query: {}, headers: { 'x-ward-key': WARD } });
    const group = (groups.body as { groups: { requestIds: string[] }[] }).groups[0];
    expect(group?.requestIds).toHaveLength(2);

    const assigned = await post(deps, '/sos/assign', { ids: group?.requestIds, team: 'NDRF boat 2' }, { 'x-ward-key': WARD });
    expect(assigned.status).toBe(201);
    const { team } = assigned.body as { team: { name: string; token: string } };
    expect(deps.repository.sos.get('request-aaa-1')).toMatchObject({ status: 'ACKNOWLEDGED', note: 'NDRF boat 2 is assigned to you', team: { name: 'NDRF boat 2' } });

    const wrong = await post(deps, '/sos/request-aaa-1/status', { status: 'RESCUED' }, { 'x-team-token': 'not-the-token' });
    expect(wrong.status).toBe(403);
    const closing = await post(deps, '/sos/request-aaa-1/status', { status: 'CLOSED' }, { 'x-team-token': team.token });
    expect(closing.status).toBe(403);
    const rescued = await post(deps, '/sos/request-aaa-1/status', { status: 'RESCUED' }, { 'x-team-token': team.token });
    expect(rescued.status).toBe(200);
    // Sent again by a phone that was offline: accepted, nothing changes.
    const again = await post(deps, '/sos/request-aaa-1/status', { status: 'RESCUED' }, { 'x-team-token': team.token });
    expect(again.status).toBe(200);

    const after = await routeRequest(deps, { method: 'GET', path: '/sos/groups', query: {}, headers: { 'x-ward-key': WARD } });
    expect((after.body as { groups: unknown[] }).groups).toHaveLength(0);
  });

  it('needs a team name and the ward key', async () => {
    const deps = dependencies();
    expect((await post(deps, '/sos/assign', { ids: ['request-aaa-1'], team: 'Boat' }, {})).status).toBe(401);
    expect((await post(deps, '/sos/assign', { ids: ['request-aaa-1'], team: '' }, { 'x-ward-key': WARD })).status).toBe(400);
  });
});

/**
 * The production additions: rain bursts, SOS triage and its SMS code, the SOS API,
 * circuit breakers, the stale-forecast fallback and the city grid.
 */
import { describe, expect, it } from 'vitest';
import { addHours, assess, BURST_3H_MM } from '../engine/src/core/assess.ts';
import { formatSosCode, parseSosCode } from '../engine/src/core/sos-code.ts';
import { canMove, readSosFacts, triage, type SosFacts } from '../engine/src/core/triage.ts';
import type { HourlyRain } from '../engine/src/core/types.ts';
import { MemoryRepository } from '../engine/src/api/repository.ts';
import { routeRequest } from '../engine/src/api/router.ts';
import type { ServiceDependencies } from '../engine/src/ports.ts';
import { assessPlace } from '../engine/src/pipeline/assess-place.ts';
import { buildGrid, gridPoints } from '../engine/src/pipeline/grid.ts';
import { CircuitBreaker, SourceUnavailableError } from '../engine/src/sources/resilience.ts';

const NOW = new Date('2026-10-11T08:00:00Z'); // 13:30 in Chennai
const VELACHERY = { lat: 12.9756, lon: 80.2207 };
const WARD_KEY = 'ward-secret';
const SMS_KEY = 'gateway-secret';

function series(mm: (hour: number) => number): HourlyRain[] {
  return Array.from({ length: 144 }, (_, i) => ({ time: addHours('2026-10-08T00:00', i), mm: mm(i) }));
}

function dependencies(overrides: Partial<ServiceDependencies> = {}): ServiceDependencies & { repository: MemoryRepository } {
  let id = 0;
  return {
    repository: new MemoryRepository(),
    fetchForecast: () => Promise.resolve({ series: series(() => 0), nowIndex: 85 }),
    fetchReplay: () => Promise.resolve({ series: series(() => 0), nowIndex: 72 }),
    fetchTerrain: () => Promise.resolve({ elevation: 9, surroundings: [8, 9, 10, 9] }),
    fetchForecastHistory: () => Promise.resolve([]),
    fetchReservoirs: () => Promise.resolve({ asOn: '2026-10-09', readings: [] }),
    wardKey: () => Promise.resolve(WARD_KEY),
    smsGatewayKey: () => Promise.resolve(SMS_KEY),
    now: () => NOW,
    newId: () => `id-${String((id += 1)).padStart(6, '0')}`,
    ...overrides,
  } as ServiceDependencies & { repository: MemoryRepository };
}

const CALM: SosFacts = { depth: 'ANKLE', rising: false, people: 2, children: 0, elderly: 0, disabled: 0, medical: false, injured: false, canMoveUp: true };

describe('rain bursts', () => {
  const flat = { terrain: { elevation: 9, surroundings: [9, 9, 9, 9] }, mapped: false, point: VELACHERY, basis: 'FORECAST' as const };

  it('treats a burst that overflows drains as heavy rain although the day total is moderate', () => {
    // 54 mm in three hours, nothing else: a moderate day by IMD's 24 hour classes.
    const burst = series((i) => (i >= 90 && i < 93 ? 18 : 0));
    const result = assess({ ...flat, series: burst, nowIndex: 85 });
    const window = result.windows.find((w) => w.burst === true);
    expect(window?.burst3hMm).toBeGreaterThanOrEqual(BURST_3H_MM);
    expect(window?.rainClass).toBe('MODERATE');
    expect(result.level).toBe('WATCH');
    expect(result.evidence.some((e) => e.statement.includes('within three hours'))).toBe(true);
  });

  it('leaves the same total spread over the day as moderate', () => {
    const spread = series((i) => (i >= 86 && i < 104 ? 3 : 0));
    const result = assess({ ...flat, series: spread, nowIndex: 85 });
    expect(result.windows.some((w) => w.burst === true)).toBe(false);
    expect(result.level).toBe('LOW');
  });
});

describe('SOS triage', () => {
  it('ranks facts, not what the sender would pick', () => {
    expect(triage(CALM).priority).toBe('P4');
    expect(triage({ ...CALM, depth: 'KNEE', elderly: 1 }).priority).toBe('P3');
    expect(triage({ ...CALM, depth: 'KNEE', elderly: 1, rising: true }).priority).toBe('P2');
    expect(triage({ ...CALM, depth: 'KNEE', elderly: 1, rising: true, canMoveUp: false }).priority).toBe('P1');
  });

  it('makes the deciding facts P1 whatever the score', () => {
    expect(triage({ ...CALM, depth: 'ROOF' }).priority).toBe('P1');
    expect(triage({ ...CALM, depth: 'CHEST', children: 1 }).priority).toBe('P1');
    expect(triage({ ...CALM, depth: 'WAIST', medical: true }).priority).toBe('P1');
  });

  it('names every point it adds', () => {
    const result = triage({ ...CALM, depth: 'WAIST', rising: true, batteryPercent: 10 });
    expect(result.reasons).toEqual(['+4 waist-deep water', '+2 water still rising', '+1 battery at 10%']);
    expect(result.score).toBe(7);
  });

  it('rejects counts that do not add up', () => {
    expect(() => readSosFacts({ depth: 'KNEE', people: 2, elderly: 3 })).toThrow(RangeError);
    expect(() => readSosFacts({ depth: 'DEEP' })).toThrow(RangeError);
  });

  it('lets a status only move forward, or close', () => {
    expect(canMove('OPEN', 'EN_ROUTE')).toBe(true);
    expect(canMove('EN_ROUTE', 'ACKNOWLEDGED')).toBe(false);
    expect(canMove('ACKNOWLEDGED', 'CLOSED')).toBe(true);
    expect(canMove('RESCUED', 'CLOSED')).toBe(false);
  });
});

describe('SOS code', () => {
  const message = { id: 'k3f9a2c1', point: { lat: 13.0418, lon: 80.2341 }, facts: { ...CALM, depth: 'WAIST' as const, elderly: 1, medical: true, rising: true, batteryPercent: 23 } };

  it('round-trips through one short SMS', () => {
    const code = formatSosCode(message);
    expect(code).toBe('VL1 #k3f9a2c1 13.04180,80.23410 D3 P2 C0 E1 X0 FMRU B23');
    expect(code.length).toBeLessThan(70);
    const parsed = parseSosCode(`Forwarded: ${code}`);
    expect(parsed).toEqual({ ok: true, message });
  });

  it('explains what is wrong with a malformed code', () => {
    expect(parseSosCode('help me')).toMatchObject({ ok: false });
    expect(parseSosCode('VL1 #k3f9a2c1 13.0,80.2 D9')).toMatchObject({ ok: false, reason: 'The depth must be D0 to D5' });
    expect(parseSosCode('VL1 #k3f9a2c1 13.0,80.2 D2 P1 E3')).toMatchObject({ ok: false, reason: 'The people counts do not add up' });
  });
});

describe('SOS API', () => {
  const post = (deps: ServiceDependencies, path: string, body: unknown, headers: Record<string, string> = {}) =>
    routeRequest(deps, { method: 'POST', path, query: {}, headers, body: JSON.stringify(body) });

  it('creates a request once, however many copies arrive', async () => {
    const deps = dependencies();
    const sos = { id: 'phone-made-id-1', lat: 13.04, lon: 80.23, depth: 'WAIST', people: 3, elderly: 1, rising: true };
    const first = await post(deps, '/sos', sos);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ priority: 'P1', status: 'OPEN', revision: 1 });
    expect((first.body as { token?: string }).token).toBeDefined();
    const relayed = await post(deps, '/sos', { ...sos, depth: 'NONE', relayed: true });
    expect(relayed.body).toMatchObject({ priority: 'P1', revision: 1 });
    expect((relayed.body as { token?: string }).token).toBeUndefined();
    expect(deps.repository.sos.size).toBe(1);
  });

  it('lets the sender update with their token, and re-triages', async () => {
    const deps = dependencies();
    const sos = { id: 'phone-made-id-2', lat: 13.04, lon: 80.23, depth: 'KNEE', people: 1 };
    const { token } = (await post(deps, '/sos', sos)).body as { token: string };
    const updated = await post(deps, '/sos', { ...sos, depth: 'ROOF', token });
    expect(updated.body).toMatchObject({ priority: 'P1', revision: 2 });
  });

  it('queues requests for rescuers by priority, behind the ward key', async () => {
    const deps = dependencies();
    await post(deps, '/sos', { id: 'phone-made-id-3', lat: 13.04, lon: 80.23, depth: 'ANKLE', people: 1 });
    await post(deps, '/sos', { id: 'phone-made-id-4', lat: 13.05, lon: 80.24, depth: 'ROOF', people: 4, children: 2 });
    const refused = await routeRequest(deps, { method: 'GET', path: '/sos', query: {} });
    expect(refused.status).toBe(401);
    const queue = await routeRequest(deps, { method: 'GET', path: '/sos', query: {}, headers: { 'x-ward-key': WARD_KEY } });
    const body = queue.body as { requests: { id: string; token?: string }[]; totals: { P1: number; people: number; vulnerable: number } };
    expect(body.requests.map((r) => r.id)).toEqual(['phone-made-id-4', 'phone-made-id-3']);
    expect(body.requests.every((r) => r.token === undefined)).toBe(true);
    expect(body.totals).toMatchObject({ P1: 1, people: 5, vulnerable: 2 });
  });

  it('moves a request forward and shows the rescuer note to the sender', async () => {
    const deps = dependencies();
    const { token } = (await post(deps, '/sos', { id: 'phone-made-id-5', lat: 13.04, lon: 80.23, depth: 'WAIST', people: 2 })).body as { token: string };
    const moved = await post(deps, '/sos/phone-made-id-5/status', { status: 'EN_ROUTE', note: 'Boat team, 20 minutes' }, { 'x-ward-key': WARD_KEY });
    expect(moved.status).toBe(200);
    const back = await post(deps, '/sos/phone-made-id-5/status', { status: 'OPEN' }, { 'x-ward-key': WARD_KEY });
    expect(back.status).toBe(409);
    const seen = await routeRequest(deps, { method: 'GET', path: '/sos/phone-made-id-5', query: {}, headers: { 'x-sos-token': token } });
    expect(seen.body).toMatchObject({ status: 'EN_ROUTE', note: 'Boat team, 20 minutes' });
  });

  it('takes an SOS by SMS and always answers with a reply to text back', async () => {
    const deps = dependencies();
    const text = 'VL1 #sms-made-id-1 13.04180,80.23410 D5 P3 C1 E0 X0 F- B9';
    const refused = await post(deps, '/sos/sms', { from: '+919800000000', text });
    expect(refused.status).toBe(401);
    const accepted = await post(deps, '/sos/sms', { from: '+91 98000 00000', text }, { 'x-gateway-key': SMS_KEY });
    expect(accepted.body).toMatchObject({ accepted: true });
    expect(deps.repository.sos.get('sms-made-id-1')).toMatchObject({ channel: 'SMS', contact: '+919800000000', triage: { priority: 'P1' } });
    const garbled = await post(deps, '/sos/sms', { from: '+919800000000', text: 'please help' }, { 'x-gateway-key': SMS_KEY });
    expect(garbled.status).toBe(200);
    expect(garbled.body).toMatchObject({ accepted: false });
  });
});

describe('circuit breaker', () => {
  it('fails fast after repeated failures and lets one trial through after the cooldown', async () => {
    let clock = 0;
    let calls = 0;
    const breaker = new CircuitBreaker('test', { failures: 2, cooldownMs: 1000, now: () => clock });
    const failing = () => {
      calls += 1;
      return Promise.reject(new Error('down'));
    };
    await expect(breaker.run(failing)).rejects.toThrow('down');
    await expect(breaker.run(failing)).rejects.toThrow('down');
    await expect(breaker.run(failing)).rejects.toBeInstanceOf(SourceUnavailableError);
    expect(calls).toBe(2);
    clock = 1000;
    expect(breaker.state).toBe('HALF_OPEN');
    await expect(breaker.run(() => Promise.resolve('back'))).resolves.toBe('back');
    expect(breaker.state).toBe('CLOSED');
  });
});

describe('stale forecast fallback', () => {
  it('answers from the last forecast when the source is down, says so, and does not cache it', async () => {
    let up = true;
    const deps = dependencies({
      fetchForecast: () => (up ? Promise.resolve({ series: series(() => 0), nowIndex: 85 }) : Promise.reject(new Error('down'))),
    });
    await assessPlace(deps, VELACHERY);
    up = false;
    const later = new Date(NOW.getTime() + 3 * 3_600_000);
    const stale = await assessPlace({ ...deps, now: () => later }, VELACHERY);
    expect(stale.quality).toMatchObject({ forecast: 'STALE', forecastFetchedAt: NOW.toISOString() });
    expect(stale.from).toBe('2026-10-11T16:00');
    expect(await deps.repository.getAssessment(VELACHERY, '2026-10-11T16:00')).toBeUndefined();
  });

  it('fails when the kept forecast is too old to act on', async () => {
    let up = true;
    const deps = dependencies({
      fetchForecast: () => (up ? Promise.resolve({ series: series(() => 0), nowIndex: 85 }) : Promise.reject(new Error('down'))),
    });
    await assessPlace(deps, VELACHERY);
    up = false;
    const tooLate = new Date(NOW.getTime() + 13 * 3_600_000);
    await expect(assessPlace({ ...deps, now: () => tooLate }, VELACHERY)).rejects.toThrow('down');
  });

  it('names an optional source that failed', async () => {
    const deps = dependencies({ fetchEnsemble: () => Promise.reject(new Error('slow')) });
    const result = await assessPlace(deps, VELACHERY);
    expect(result.quality).toEqual({ forecast: 'LIVE', missing: ['ENSEMBLE'] });
  });
});

describe('city grid', () => {
  const bounds = { south: 13.0, west: 80.2, north: 13.02, east: 80.22 };

  it('lays out cells evenly over the bounds', () => {
    expect(gridPoints(bounds, 0.01)).toHaveLength(9);
  });

  it('fetches rain once per weather area, caps new terrain per run, and stores the grid', async () => {
    let forecasts = 0;
    let terrain = 0;
    const deps = dependencies({
      fetchForecast: () => {
        forecasts += 1;
        return Promise.resolve({ series: series(() => 0), nowIndex: 85 });
      },
      fetchTerrain: () => {
        terrain += 1;
        return Promise.resolve({ elevation: 9, surroundings: [9, 9, 9, 9] });
      },
    });
    const first = await buildGrid(deps, { bounds, newPlacesPerRun: 5 });
    expect(forecasts).toBe(1);
    expect(first.cells).toHaveLength(5);
    expect(first.pending).toBe(4);
    const second = await buildGrid(deps, { bounds, newPlacesPerRun: 5 });
    expect(second.cells).toHaveLength(9);
    expect(terrain).toBe(9);
    const served = await routeRequest(deps, { method: 'GET', path: '/grid', query: {} });
    expect(served.headers?.['cache-control']).toContain('max-age');
    expect((served.body as { cells: unknown[] }).cells).toHaveLength(9);
  });
});

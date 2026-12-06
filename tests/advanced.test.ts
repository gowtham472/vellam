import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { checkOnPeople, nextState } from '../engine/src/features/checkins.ts';
import { MemoryRepository, rememberFlooding } from '../engine/src/api/repository.ts';
import { routeRequest } from '../engine/src/api/router.ts';
import { assessPlace, type ServiceDependencies } from '../engine/src/api/service.ts';
import { clusterReports, memoryPriority } from '../engine/src/features/ward.ts';
import { addHours, assess, type AssessmentInput } from '../engine/src/core/assess.ts';
import { CATCHMENT_SAMPLES, catchmentGrid, fillHollows, millionLitres, traceCatchment } from '../engine/src/core/catchment.ts';
import { chanceWithin, memberSeries, outlookFrom, withOutlook } from '../engine/src/core/outlook.ts';
import { highestSea, highTideMark } from '../engine/src/core/tide.ts';
import type { CheckIn, HourlyRain, SeaLevel, Terrain, WaterReport } from '../engine/src/core/types.ts';
import { decodePng } from '../engine/src/sources/terrain-tiles.ts';

const VELACHERY = { lat: 12.9756, lon: 80.2207 };
const HIGH_GROUND: Terrain = { elevation: 20, surroundings: [20, 21, 19, 20] };

/** 72 dry hours of history, then 48 hours raining at a steady hourly rate. */
function series(mmPerHour: number): HourlyRain[] {
  return Array.from({ length: 120 }, (_, i) => ({ time: addHours('2026-10-09T00:00', i), mm: i < 72 ? 0 : mmPerHour }));
}

function input(overrides: Partial<AssessmentInput>): AssessmentInput {
  return { point: VELACHERY, series: series(0), nowIndex: 72, basis: 'FORECAST', terrain: HIGH_GROUND, mapped: true, ...overrides };
}

/** Heights on the catchment grid as a function of distance from its centre, in samples. */
function grid(height: (rowsFromCentre: number, colsFromCentre: number) => number): number[] {
  const middle = (CATCHMENT_SAMPLES - 1) / 2;
  return Array.from({ length: CATCHMENT_SAMPLES * CATCHMENT_SAMPLES }, (_, cell) =>
    height(Math.floor(cell / CATCHMENT_SAMPLES) - middle, (cell % CATCHMENT_SAMPLES) - middle),
  );
}

describe('traceCatchment', () => {
  it('counts the whole grid when every slope leads to the centre', () => {
    const bowl = traceCatchment(grid((r, c) => Math.hypot(r, c)));
    expect(bowl.areaKm2).toBe(39.69);
    expect(bowl.extentKm).toBe(6);
  });

  it('counts only the block around the centre on a hilltop', () => {
    expect(traceCatchment(grid((r, c) => 100 - Math.hypot(r, c))).areaKm2).toBe(0.81);
  });

  it('crosses a shallow hollow but stops at a deep one', () => {
    // A valley sloping down to the west along the centre row, with a hollow two samples
    // east of the centre. Without it, the whole eastern half reaches the centre: 252 samples.
    const valley = (depth: number) => grid((r, c) => c + Math.abs(r) * 3 - (r === 0 && c === 2 ? depth : 0));
    expect(traceCatchment(valley(0)).areaKm2).toBe(22.68);
    expect(traceCatchment(valley(2)).areaKm2).toBe(22.68);
    // A hollow 19 m below its spill point holds everything east of it.
    expect(traceCatchment(valley(20)).areaKm2).toBe(5.67);
    const pit = ((CATCHMENT_SAMPLES - 1) / 2) * CATCHMENT_SAMPLES + (CATCHMENT_SAMPLES - 1) / 2 + 2;
    expect(fillHollows(valley(20), CATCHMENT_SAMPLES)[pit]).toBeCloseTo(1, 2);
  });

  it('lays the grid out centred on the place, 300 m apart', () => {
    const points = catchmentGrid(VELACHERY);
    expect(points).toHaveLength(441);
    expect(points[220]?.lat).toBeCloseTo(VELACHERY.lat, 6);
    expect(points[220]?.lon).toBeCloseTo(VELACHERY.lon, 6);
  });

  it('turns rain on land into a volume', () => {
    expect(millionLitres(2.5, 100)).toBe(250);
  });
});

describe('decodePng', () => {
  function chunk(type: string, data: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + data.length);
    new DataView(out.buffer).setUint32(0, data.length);
    out.set(Buffer.from(type, 'ascii'), 4);
    out.set(data, 8);
    return out;
  }

  it('reads truecolour rows written with the Sub and Up filters', () => {
    const header = new Uint8Array(13);
    new DataView(header.buffer).setUint32(0, 2);
    new DataView(header.buffer).setUint32(4, 2);
    header.set([8, 2, 0, 0, 0], 8);
    const rows = Uint8Array.from([1, 128, 10, 0, 0, 10, 0, 2, 0, 20, 0, 1, 236, 0]);
    const file = Buffer.concat([
      Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', new Uint8Array()),
    ]);
    const raster = decodePng(file);
    expect([...raster.rgb]).toEqual([128, 10, 0, 128, 20, 0, 128, 30, 0, 129, 0, 0]);
  });
});

describe('tide lock', () => {
  const hours = Array.from({ length: 96 }, (_, i) => {
    const time = addHours('2026-10-12T00:00', i);
    return { time, metres: time >= '2026-10-13T06:00' && time < '2026-10-13T12:00' ? 1 : 0.2 };
  });
  const sea: SeaLevel = { hours };

  it('takes the top third of the forecast range as high tide', () => {
    expect(highTideMark(sea)).toBeCloseTo(0.733, 3);
    expect(highTideMark({ hours: hours.map((hour) => ({ ...hour, metres: 0.5 })) })).toBeUndefined();
    expect(highestSea(sea, '2026-10-13T06:00', '2026-10-13T12:00')).toBe(1);
  });

  it('raises a window where very heavy rain meets high tide, and only that window', () => {
    const result = assess(input({ series: series(5), seaLevel: sea }));
    const locked = result.windows.find((window) => window.start === '2026-10-13T06:00');
    const before = result.windows.find((window) => window.start === '2026-10-13T00:00');
    expect(locked?.tideLocked).toBe(true);
    expect(locked?.level).toBe('HIGH');
    expect(before?.level).toBe('WATCH');
    expect(result.factors.map((factor) => factor.id)).toContain('TIDE_LOCK');
    expect(result.tidal).toBe(true);
    expect(result.evidence.some((item) => item.source === 'TIDE')).toBe(true);
  });

  it('does nothing under a dry sky', () => {
    const result = assess(input({ seaLevel: sea }));
    expect(result.windows.some((window) => window.tideLocked === true)).toBe(false);
    expect(result.level).toBe('LOW');
  });
});

describe('upstream factor', () => {
  it('counts a large catchment and states the volume of rain on it', () => {
    const result = assess(input({ series: series(5), catchment: { areaKm2: 3, extentKm: 6 } }));
    const upstream = result.factors.find((factor) => factor.id === 'UPSTREAM');
    expect(upstream?.weight).toBe(1);
    expect(upstream?.evidence.statement).toContain('360 million litres');
    expect(result.level).toBe('HIGH');
  });

  it('leaves a small catchment out', () => {
    const result = assess(input({ series: series(5), catchment: { areaKm2: 1.2, extentKm: 6 } }));
    expect(result.factors.some((factor) => factor.id === 'UPSTREAM')).toBe(false);
  });
});

describe('ensemble outlook', () => {
  const base = series(0);
  const member = (mmPerHour: number) => new Map(base.map((hour) => [hour.time, mmPerHour]));

  it('turns the share of members reaching each level into a chance', () => {
    const runs = memberSeries(base, 72, [member(5), member(0), member(10)]).map((rain) => assess(input({ series: rain })));
    const outlook = outlookFrom('test ensemble', runs);
    expect(outlook?.members).toBe(3);
    expect(outlook?.overall).toEqual({ WATCH: 0.67, HIGH: 0.33, SEVERE: 0 });
    expect(outlook === undefined ? 0 : chanceWithin(outlook, 48)).toBe(0.33);
  });

  it('leaves out a member that does not cover the next 48 hours', () => {
    const short = new Map([...member(5)].slice(0, 90));
    expect(memberSeries(base, 72, [short, member(1)])).toHaveLength(1);
  });

  it('keeps the past rain every member shares', () => {
    const history = base.map((hour, i) => ({ ...hour, mm: i < 72 ? 2 : 0 }));
    const [first] = memberSeries(history, 72, [member(7)]);
    expect(first?.[10]?.mm).toBe(2);
    expect(first?.[80]?.mm).toBe(7);
  });

  it('places the ensemble right after the forecast in the reasons', () => {
    const result = assess(input({ series: series(5) }));
    const outlook = outlookFrom('test ensemble', [result]);
    if (outlook === undefined) throw new Error('No outlook');
    const withChance = withOutlook(result, outlook);
    expect(withChance.evidence[1]?.source).toBe('ENSEMBLE');
    expect(withChance.level).toBe(result.level);
  });
});

const NOW = new Date('2026-10-11T08:00:00Z'); // 13:30 in Chennai

function rain(mmPerHour: number): HourlyRain[] {
  return Array.from({ length: 144 }, (_, i) => ({ time: addHours('2026-10-08T00:00', i), mm: i < 85 ? 0 : mmPerHour }));
}

function dependencies(mmPerHour = 10, overrides: Partial<ServiceDependencies> = {}) {
  const published: { topic: string; subject: string; message: string }[] = [];
  const subscribed: { email: string; topics: readonly string[] }[] = [];
  let id = 0;
  let now = NOW;
  const deps = {
    repository: new MemoryRepository(),
    fetchForecast: () => Promise.resolve({ series: rain(mmPerHour), nowIndex: 85 }),
    fetchReplay: () => Promise.resolve({ series: rain(mmPerHour), nowIndex: 72 }),
    fetchTerrain: () => Promise.resolve({ elevation: 9, surroundings: [8, 9, 10, 9] }),
    fetchForecastHistory: () => Promise.resolve([]),
    fetchReservoirs: () => Promise.resolve({ asOn: '2026-10-09', readings: [] }),
    publishAlert: (topic, subject, message) => {
      published.push({ topic, subject, message });
      return Promise.resolve();
    },
    subscribeToTopics: (email, topics) => {
      subscribed.push({ email, topics });
      return Promise.resolve(true);
    },
    publicUrl: 'https://vellam.example',
    now: () => now,
    newId: () => `id-${String((id += 1))}`,
    ...overrides,
  } as ServiceDependencies & { repository: MemoryRepository };
  return {
    deps,
    published,
    subscribed,
    later: (hours: number) => {
      now = new Date(now.getTime() + hours * 3_600_000);
    },
  };
}

describe('assessPlace with the new sources', () => {
  it('adds the ensemble outlook, the catchment and the tide for low ground', async () => {
    const { deps } = dependencies(2, {
      fetchEnsemble: () =>
        Promise.resolve({ model: 'test ensemble', members: [0, 2, 12].map((mm) => new Map(rain(mm).map((hour) => [hour.time, mm]))) }),
      fetchCatchment: () => Promise.resolve({ areaKm2: 4, extentKm: 6 }),
      fetchSeaLevel: () => Promise.resolve({ hours: rain(0).map((hour, i) => ({ time: hour.time, metres: i % 12 < 6 ? 0.9 : 0.1 })) }),
    });
    const assessment = await assessPlace(deps, VELACHERY);
    expect(assessment.outlook?.members).toBe(3);
    expect(assessment.outlook?.overall.HIGH).toBeGreaterThan(0);
    expect(assessment.catchment?.areaKm2).toBe(4);
    expect(assessment.tidal).toBe(true);
    expect(await deps.repository.getCatchment(VELACHERY)).toEqual({ areaKm2: 4, extentKm: 6 });
  });

  it('answers without an outlook when the ensemble fails, and does not keep that answer', async () => {
    let calls = 0;
    const { deps } = dependencies(2, {
      fetchEnsemble: () => {
        calls += 1;
        return Promise.reject(new Error('ensemble down'));
      },
    });
    const first = await assessPlace(deps, VELACHERY);
    expect(first.outlook).toBeUndefined();
    await assessPlace(deps, VELACHERY);
    expect(calls).toBe(2);
  });

  it('does not ask for the tide on high ground', async () => {
    let asked = false;
    const { deps } = dependencies(2, {
      fetchTerrain: () => Promise.resolve({ elevation: 40, surroundings: [40, 41, 39, 40] }),
      fetchSeaLevel: () => {
        asked = true;
        return Promise.resolve(undefined);
      },
    });
    await assessPlace(deps, VELACHERY);
    expect(asked).toBe(false);
  });
});

describe('flood record', () => {
  const report = (at: string, depth: WaterReport['depth']): WaterReport => ({ id: at, point: VELACHERY, depth, at });

  it('counts distinct days and keeps the deepest water', () => {
    let memory = rememberFlooding(undefined, report('2026-10-11T08:00:00Z', 'KNEE'));
    memory = rememberFlooding(memory, report('2026-10-11T09:00:00Z', 'ANKLE'));
    memory = rememberFlooding(memory, report('2026-11-02T09:00:00Z', 'WAIST'));
    expect(memory.days).toEqual(['2026-10-11', '2026-11-02']);
    expect(memory.reports).toBe(3);
    expect(memory.deepest).toBe('WAIST');
    expect(memoryPriority(memory, 50).score).toBe(3 * 2 + 3 + 2 + 2);
  });

  it('records reports of water and not reports of a dry street', async () => {
    const { deps } = dependencies();
    const post = (depth: string) => routeRequest(deps, { method: 'POST', path: '/reports', query: {}, body: JSON.stringify({ ...VELACHERY, depth }) });
    await post('NONE');
    expect(deps.repository.memory.size).toBe(0);
    await post('KNEE');
    expect([...deps.repository.memory.values()][0]?.deepest).toBe('KNEE');
  });
});

describe('check-ins', () => {
  const create = (deps: ServiceDependencies, body: Record<string, unknown>) =>
    routeRequest(deps, { method: 'POST', path: '/checkins', query: {}, body: JSON.stringify(body) });

  it('subscribes the volunteer and the backup to their own topics and stores no address', async () => {
    const { deps, subscribed } = dependencies();
    const response = await create(deps, { ...VELACHERY, email: 'friend@example.com', backupEmail: 'warden@example.com' });
    expect(response.status).toBe(201);
    expect(subscribed).toEqual([
      { email: 'friend@example.com', topics: ['CHECKIN#id-1'] },
      { email: 'warden@example.com', topics: ['ESCALATE#id-1'] },
    ]);
    const stored = await deps.repository.getCheckIn('id-1');
    expect(stored?.hasBackup).toBe(true);
    expect(JSON.stringify(stored)).not.toContain('example.com');
  });

  it('rejects a backup that is the volunteer', async () => {
    const { deps } = dependencies();
    expect((await create(deps, { ...VELACHERY, email: 'a@example.com', backupEmail: 'A@example.com' })).status).toBe(400);
  });

  it('prompts when the street reaches HIGH, escalates when nobody answers, and resets when risk passes', async () => {
    const { deps, published, later } = dependencies(10);
    await create(deps, { ...VELACHERY, email: 'friend@example.com', backupEmail: 'warden@example.com' });

    await checkOnPeople(deps);
    expect(published.map((message) => message.topic)).toEqual(['CHECKIN#id-1']);
    expect(published[0]?.message).toContain('https://vellam.example/#/safe/id-1/id-2');
    expect((await deps.repository.getCheckIn('id-1'))?.state).toBe('PROMPTED');

    later(3);
    await checkOnPeople(deps);
    expect(published.map((message) => message.topic)).toEqual(['CHECKIN#id-1', 'ESCALATE#id-1']);
    expect((await deps.repository.getCheckIn('id-1'))?.state).toBe('ESCALATED');

    later(3);
    await checkOnPeople(deps);
    expect(published).toHaveLength(2);
  });

  it('marks the person safe only with the right token, and then stays quiet', async () => {
    const { deps, published } = dependencies(10);
    await create(deps, { ...VELACHERY, email: 'friend@example.com' });
    const answer = (token: string) => routeRequest(deps, { method: 'POST', path: '/checkins/id-1/safe', query: {}, body: JSON.stringify({ token }) });
    expect((await answer('guess')).status).toBe(403);
    expect((await answer('id-2')).status).toBe(200);
    await checkOnPeople(deps);
    expect(published).toHaveLength(0);
  });

  it('returns to waiting once the risk passes', () => {
    const checkIn: CheckIn = { id: 'x', point: VELACHERY, token: 't', state: 'SAFE', since: NOW.toISOString(), hasBackup: false, createdAt: NOW.toISOString() };
    expect(nextState(checkIn, false, NOW).state).toBe('IDLE');
    expect(nextState({ ...checkIn, state: 'PROMPTED' }, true, new Date(NOW.getTime() + 3 * 3_600_000))).toEqual({ state: 'ESCALATED' });
  });
});

describe('ward console', () => {
  const open = (deps: ServiceDependencies, key?: string) =>
    routeRequest(deps, { method: 'GET', path: '/ward', query: { lat: String(VELACHERY.lat), lon: String(VELACHERY.lon) }, headers: key === undefined ? {} : { 'x-ward-key': key } });

  it('is closed where no key is set, and refuses a wrong key', async () => {
    expect((await open(dependencies().deps, 'anything')).status).toBe(503);
    const { deps } = dependencies(10, { wardKey: () => Promise.resolve('ward-secret') });
    expect((await open(deps)).status).toBe(401);
    expect((await open(deps, 'ward-secre')).status).toBe(401);
  });

  it('groups reports by street and lists check-ins waiting on someone', async () => {
    const { deps } = dependencies(10, { wardKey: () => Promise.resolve('ward-secret') });
    const post = (lat: number, depth: string) =>
      routeRequest(deps, { method: 'POST', path: '/reports', query: {}, body: JSON.stringify({ lat, lon: VELACHERY.lon, depth }) });
    await post(VELACHERY.lat, 'KNEE');
    await post(VELACHERY.lat + 0.0004, 'ANKLE');
    await post(VELACHERY.lat + 0.01, 'WAIST');
    await routeRequest(deps, { method: 'POST', path: '/checkins', query: {}, body: JSON.stringify({ ...VELACHERY, email: 'friend@example.com' }) });
    await checkOnPeople(deps);

    const response = await open(deps, 'ward-secret');
    expect(response.status).toBe(200);
    const view = response.body as { clusters: { reports: number; deepest: string }[]; checkIns: { state: string }[]; desilting: unknown[] };
    expect(view.clusters.map((cluster) => [cluster.deepest, cluster.reports])).toEqual([
      ['WAIST', 1],
      ['KNEE', 2],
    ]);
    expect(view.checkIns.map((checkIn) => checkIn.state)).toEqual(['PROMPTED']);
    expect(view.desilting.length).toBeGreaterThan(0);
  });

  it('clusters reports newest first into groups 150 m across', () => {
    const at = (lat: number, time: string): WaterReport => ({ id: time, point: { lat, lon: VELACHERY.lon }, depth: 'ANKLE', at: time });
    const clusters = clusterReports([at(12.97, '2026-10-11T01:00:00Z'), at(12.9705, '2026-10-11T02:00:00Z'), at(12.98, '2026-10-11T03:00:00Z')]);
    expect(clusters.map((cluster) => cluster.reports).sort()).toEqual([1, 2]);
  });
});

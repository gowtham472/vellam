import { afterEach, describe, expect, it, vi } from 'vitest';
import example from './fixtures/city-packs.json' with { type: 'json' };
import { parseCityPacks } from '../engine/src/data/cities.ts';
import { CHENNAI, CITY_PACKS } from '../engine/src/data/reference.ts';
import { MemoryRepository } from '../engine/src/api/repository.ts';
import { readDate, readPoint } from '../engine/src/api/http.ts';
import { routeRequest } from '../engine/src/api/router.ts';
import { addHours, RULES_VERSION } from '../engine/src/core/assess.ts';
import { dailyChecks } from '../engine/src/core/verify.ts';
import { buildGrid, gridPoints } from '../engine/src/pipeline/grid.ts';
import { assessPlace } from '../engine/src/pipeline/assess-place.ts';
import { buildSnapshot, citySnapshot } from '../engine/src/pipeline/snapshot.ts';
import { fetchReplay } from '../engine/src/sources/open-meteo.ts';
import type { ServiceDependencies } from '../engine/src/ports.ts';

const city = parseCityPacks(example, CHENNAI)[0]!;
const point = { lat: 18.515, lon: 73.855 };
const date = '2023-12-04';
const rain = (day: string) => ({
  series: Array.from({length: 144}, (_, i) => ({ time: addHours(day + 'T00:00', i - 72), mm: 8 })), nowIndex: 72,
});
const deps = (): ServiceDependencies => ({
  cities: [CHENNAI, city],
  repository: new MemoryRepository(),
  now: () => new Date('2023-12-03T18:30Z'),
  fetchForecast: async () => rain(date),
  fetchReplay: async (_, day) => rain(day),
  fetchTerrain: async () => ({ elevation: 22, surroundings: [21,22,22,22] }),
  fetchReservoirs: vi.fn(async () => ({ asOn: date, readings: [] })),
  fetchForecastHistory: async () => [],
  publishAlert: vi.fn(async () => {}),
  newId: () => 'test',
});
const get = (d: ServiceDependencies, path: string, query: Record<string, string> = {}) =>
  routeRequest(d, {method:'GET', path, query});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('new city data', () => {
  it('rejects duplicate, overlapping or inconsistent maps before registration', () => {
    const pack = example[0]!;
    expect(CITY_PACKS.some(c => c.id === city.id)).toBe(false);
    expect(() => parseCityPacks([pack,pack], CHENNAI)).toThrow(/duplicate/);
    expect(() => parseCityPacks([pack,{ ...pack, id: 'second' }], CHENNAI)).toThrow(/overlap/);
    for (const bad of [
      {id: 'chennai'}, {places: []}, {places: [...pack.places,...pack.places]},
      {grid: {...pack.grid, step: 0}}, {grid: {...pack.grid, west: 72}},
      {history: {...pack.history, through: '2024-02-31'}}, {history: {...pack.history, points: [[0,0]]}},
      {water: {...pack.water, points: [[18.52,73.85,4,0]]}},
      {water: {...pack.water, source: 'file:///test'}}, {water: {...pack.water, points: []}},
    ]) expect(() => parseCityPacks([{ ...pack, ...bad }], CHENNAI)).toThrow();
    expect(() => gridPoints(city.grid, 0.00001)).toThrow();
    expect(() => gridPoints(city.grid, Number.NaN)).toThrow();
  });

  it('uses local history only after its last event and within its own coverage', async () => {
    const d = deps();
    const a = await assessPlace(d, point, date);
    expect(a).toMatchObject({cityId: city.id, cityRevision: city.revision, floodedStreetMetres: 0, historyThrough: '2020-10-01'});
    expect(a.evidence.map(e => e.statement).join(' ')).not.toMatch(/Chennai|2015/);
    expect(a.evidence.some(e => e.link === city.history?.source)).toBe(true);
    for (const day of ['2019-01-01', '2020-10-01']) {
      expect((await assessPlace(d, point, day)).historyThrough).toBeUndefined();
    }
    expect((await assessPlace(d, { ...point, lat: 18.56 }, date)).historyThrough).toBeUndefined();
    expect((await assessPlace(d, { lat: 12.9756, lon: 80.2207 }, '2015-12-01')).historyThrough).toBeUndefined();
    expect(d.fetchReservoirs).not.toHaveBeenCalled();
    const view = await get(d, '/assess', {lat:'18.515',lon:'73.855',city:city.id,date});
    expect(view.status).toBe(200);
    expect(JSON.stringify((view.body as {helplines: unknown}).helplines)).not.toContain('1913');
    expect((await get(d, '/assess', {lat:'18.515',lon:'73.855',city:'chennai'})).status).toBe(400);
  });

  it('separates grids, snapshots, city versions and alerts', async () => {
    const d = deps();
    const q = { city: city.id };
    expect((await get(d, '/cities')).body).toHaveLength(2);
    expect((await get(d, '/places', q)).body).toHaveLength(2);
    expect((await get(d, '/reservoirs', q)).status).toBe(404);
    expect((await get(d, '/grid', {city:'missing'})).status).toBe(400);
    const snapshot = await buildSnapshot(d, undefined, city.id);
    expect(snapshot).toMatchObject({cityId: city.id, rulesVersion: RULES_VERSION, missing: []});
    expect((await get(d, '/city', q)).body).toEqual(snapshot);
    const grid = await buildGrid(d, q);
    expect(grid.cells).toHaveLength(4);
    expect((await get(d, '/grid', q)).body).toEqual(grid);
    expect((await get(d, '/grid')).status).toBe(404);
    const revised = { ...d, cities: [CHENNAI, {...city, revision: '2'}] };
    expect((await get(revised, '/city', q)).status).toBe(404);
    expect((await get(revised, '/grid', q)).status).toBe(404);
    expect((await assessPlace(revised,point)).cityRevision).toBe('2');
    expect(d.publishAlert).not.toHaveBeenCalled();
  });

  it('retains the last complete replay if a locality fails twice', async () => {
    const d = deps();
    const original = await buildSnapshot(d, date, city.id);
    vi.spyOn(console,'warn').mockImplementation(() => {});
    const broken = { ...d, fetchReplay: async (p: typeof point) => {
      if (p.lat === point.lat) throw new Error('No rain data');
      return rain(date);
    }};
    await expect(buildSnapshot(broken, date, city.id)).rejects.toThrow(/Incomplete replay/);
    expect(await citySnapshot(d,date,city.id)).toEqual(original);
    expect(d.publishAlert).not.toHaveBeenCalled();
  });

  it('separates terrain and rain at nearby points in one report cell', async () => {
    const repo = new MemoryRepository();
    const other = {lat: 18.5151, lon: point.lon};
    await repo.saveTerrain(point, {elevation:8, surroundings:[7]});
    await repo.saveForecast(point, { series: rain(date).series, fetchedAt: new Date().toISOString() });
    expect(await repo.getTerrain(other)).toBeUndefined();
    expect(await repo.getForecast(other)).toBeUndefined();
  });
});
describe('bad inputs', () => {
  it('rejects invalid coordinates and rolled-over dates', () => {
    for (const lat of [null,[13],true,'0xd','',NaN,Infinity]) expect(() => readPoint({lat,lon:80})).toThrow();
    expect(() => readDate('2023-02-29')).toThrow();
    expect(readDate('2024-02-29')).toBe('2024-02-29');
  });
  it('requires 24 distinct hours to credit a daily forecast', () => {
    const hours = rain(date).series.slice(0,24).map(({ time }) => ({time, observedMm:1, dayAheadMm:1}));
    expect(dailyChecks(hours)).toHaveLength(1);
    expect(dailyChecks([...hours,hours[0]!])).toHaveLength(0);
    expect(dailyChecks([...hours.slice(1),hours[1]!])).toHaveLength(0);
  });
  it.each(['duplicate','truncated','negative','missing'])('rejects %s historical weather', async (issue) => {
    const time = rain(date).series.map(h => h.time);
    const precipitation: (number|null)[] = time.map(() => 0);
    if (issue === 'duplicate') time[84] = time[83]!;
    if (issue === 'truncated') time.length = 119;
    if (issue === 'negative') precipitation[79] = -1;
    if (issue === 'missing') precipitation.fill(null, 75, 80);
    vi.stubGlobal('fetch',async () => Response.json({ latitude:18.5, longitude:73.8, hourly:{time, precipitation} }));
    await expect(fetchReplay(point,date)).rejects.toThrow();
  });
});


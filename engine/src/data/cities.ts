import type { Point } from '../core/types.ts';
import { isInsideMap, type FloodHistory, type WaterMap } from '../core/water.ts';

export interface CityPack {
  readonly id: string;
  readonly name: string;
  readonly revision: string;
  readonly water: WaterMap & { source: string };
  readonly history?: FloodHistory & { through: string; source: string };
  readonly places: readonly (Point & { name: string })[];
  readonly grid: { south: number; west: number; north: number; east: number; step: number };
}

function requireThat(ok: unknown, problem: string): asserts ok {
  if (!ok) throw new Error('City data: ' + problem);
}

function object(value: unknown): asserts value is Record<string, unknown> {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value), 'expected an object');
}

function label(value: unknown, field: string): asserts value is string {
  requireThat(typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 100 && !/[\x00-\x1f]/.test(value), 'invalid ' + field);
}

function bounds(v: unknown): asserts v is WaterMap['bounds'] {
  requireThat(Array.isArray(v) && v.length === 4 && v.every(Number.isFinite), 'expected numeric south, west, north, east');
  const [s,w,n,e] = v;
  requireThat(6 <= s && s < n && n <= 37.5 && 68 <= w && w < e && e <= 97.5, 'invalid bounds in India');
}

function unique(seen: Set<string>, key: string): void {
  requireThat(!seen.has(key), 'duplicate ' + key);
  seen.add(key);
}

function inside(coverage: WaterMap['bounds'], lat: unknown, lon: unknown): void {
  requireThat(typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)
    && isInsideMap({bounds:coverage}, {lat,lon}), 'missing or out-of-coverage coordinates');
}

function dataset(layer: unknown, history: boolean): asserts layer is Record<string, unknown> & { bounds: WaterMap['bounds'] } {
  object(layer);
  bounds(layer.bounds);
  requireThat(typeof layer.source === 'string' && layer.source.trim() === layer.source && layer.source.length <= 2048, 'invalid source');
  const url = new URL(layer.source);
  requireThat(url.protocol === 'https:' && !url.username && !url.password && !url.search, 'use a public HTTPS source without credentials or query parameters');
  requireThat(Array.isArray(layer.points) && layer.points.length > 0, 'empty layer, omit history if unavailable');
  if (history) {
    const date = layer.through;
    requireThat(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0,10) === date, 'invalid history cutoff');
  } else {
    requireThat(Array.isArray(layer.names) && Array.isArray(layer.kinds), 'water names and kinds required');
    for (const name of layer.names) if (name !== '') label(name, 'water name');
    for (const kind of layer.kinds) label(kind, 'water kind');
  }
  for (const row of layer.points) {
    requireThat(Array.isArray(row) && row.length === (history ? 2 : 4), 'invalid map row');
    inside(layer.bounds, row[0], row[1]);
    if (!history) {
      for (const [index, values] of [[row[2],layer.names],[row[3],layer.kinds]] as const) {
        requireThat(Array.isArray(values) && Number.isInteger(index) && index >= 0 && index < values.length, 'invalid water lookup index');
      }
    }
  }
}

export function validateGrid(g: CityPack['grid']): void {
  bounds([g.south,g.west,g.north,g.east]);
  requireThat(Number.isFinite(g.step) && g.step >= 0.00001, 'invalid grid step');
  const count = (length: number) => Math.floor(length / g.step + 1e-9) + 1;
  requireThat(count(g.north - g.south) * count(g.east - g.west) <= 1000, 'split grids above 1000 cells');
}

/** Additional cities only. Reject ambiguous boundaries instead of picking the first matching city. */
export function parseCityPacks(raw: unknown, base: CityPack): CityPack[] {
  requireThat(Array.isArray(raw), 'expected an array of cities');
  const packs: CityPack[] = [];
  const ids = new Set([base.id]);
  for (const data of raw) {
    object(data);
    label(data.id,'id');
    requireThat(/^[a-z][a-z0-9-]{0,39}$/.test(data.id), 'invalid city id');
    unique(ids,data.id);
    label(data.name,'city name');
    label(data.revision,'revision');
    requireThat(/^[a-zA-Z0-9._-]{1,40}$/.test(data.revision), 'invalid revision');
    dataset(data.water,false);
    const coverage = data.water.bounds;
    const [s,w,n,e] = coverage;
    for (const city of [base,...packs]) {
      const [a,b,c,d] = city.water.bounds;
      requireThat(s > c || n < a || w > d || e < b, 'overlapping city coverage: ' + city.id);
    }
    if (data.history !== undefined) {
      dataset(data.history,true);
      const [hs,hw,hn,he] = data.history.bounds;
      inside(coverage,hs,hw);
      inside(coverage,hn,he);
    }
    object(data.grid);
    validateGrid(data.grid as unknown as CityPack['grid']);
    inside(coverage,data.grid.south,data.grid.west);
    inside(coverage,data.grid.north,data.grid.east);
    requireThat(Array.isArray(data.places) && data.places.length > 0 && data.places.length <= 150, 'expected 1 to 150 localities per snapshot');
    const names = new Set<string>();
    const points = new Set<string>();
    for (const place of data.places) {
      object(place);
      label(place.name,'locality name');
      inside(coverage,place.lat,place.lon);
      unique(names,place.name.normalize().toLowerCase());
      unique(points,Number(place.lat).toFixed(5) + ',' + Number(place.lon).toFixed(5));
    }
    packs.push(data as unknown as CityPack);
  }
  return packs;
}


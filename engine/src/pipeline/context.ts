/**
 * Stage 1 of an assessment: everything about a place except the rain.
 *
 * Most of it never changes (terrain, catchment, water nearby) and is fetched once per place
 * and kept for good. The reservoir bulletin changes daily and the sea level hourly. Each
 * part has its own failure rule:
 *
 * | Part         | Source                        | Kept                | On failure                      |
 * |--------------|-------------------------------|---------------------|---------------------------------|
 * | terrain      | Open-Meteo elevation          | forever             | the assessment fails            |
 * | catchment    | AWS terrain tiles             | forever             | left out, named in quality      |
 * | water        | bundled map / Overpass        | forever when found  | left out, named in quality      |
 * | reservoir    | WRD bulletin                  | 6 h live, past kept | left out, named in quality      |
 * | sea level    | Open-Meteo marine             | not kept            | left out, named in quality      |
 */
import { DOWNSTREAM, RIVER_REACH_METRES, type ReservoirReport, type RiverExposure } from '../core/reservoirs.ts';
import { TIDAL_GROUND_METRES } from '../core/tide.ts';
import type { Catchment, NearestWater, Point, SeaLevel, Terrain } from '../core/types.ts';
import { historyBoundaryHits, isInsideMap, nearestFloodedStreet, nearestNamedWater, nearestWater } from '../core/water.ts';
import { CHENNAI, cityAt, WATER_MAP } from '../data/reference.ts';
import type { ServiceDependencies } from '../ports.ts';
import { shiftDate } from '../sources/open-meteo.ts';
import { optional, type MissingInputs } from './optional.ts';

const RESERVOIR_CACHE_HOURS = 6;

export interface PlaceContext {
  readonly cityId?: string;
  readonly cityRevision?: string;
  readonly historyThrough?: string;
  readonly historySource?: string;
  readonly waterSource?: string;
  readonly terrain: Terrain;
  readonly mapped: boolean;
  readonly nearestWater?: NearestWater;
  readonly waterSearched?: boolean;
  readonly floodedStreetMetres?: number;
  readonly historyHits?: number;
  readonly riverExposure?: RiverExposure;
  readonly catchment?: Catchment;
  readonly seaLevel?: SeaLevel;
}

export interface ContextOptions {
  readonly terrain?: Terrain;
  /** A past date for a replay; absent for the live forecast. */
  readonly date?: string;
  /** False when many places are assessed in a row: only water earlier lookups found is used. */
  readonly lookUpWater: boolean;
  readonly missing: MissingInputs;
  /**
   * Sea level already fetched for the area, null for none. The grid fetches it once per
   * weather cell instead of once per place; absent, it is fetched here when the place is low.
   */
  readonly seaLevel?: SeaLevel | null;
}

/**
 * The reservoir bulletin for the live forecast, or for a replay that starts on `date`.
 *
 * A replay covers 48 hours and already uses the rain recorded through them, so it reads
 * the bulletin from the morning inside that period, the day after it starts. In December
 * 2015 the record rain fell on the 1st and the 29,000 cusec release is in the bulletin of
 * the 2nd; reading the bulletin of the 1st would show a reservoir that had not opened yet.
 */
export async function reservoirsFor(deps: ServiceDependencies, date?: string): Promise<ReservoirReport> {
  const bulletin = date === undefined ? undefined : shiftDate(date, 1);
  const key = bulletin ?? 'LIVE';
  const known = await deps.repository.getReservoirs(key);
  if (known !== undefined) return known;
  const report = await deps.fetchReservoirs(bulletin);
  await deps.repository.saveReservoirs(key, report, deps.now(), date === undefined ? RESERVOIR_CACHE_HOURS : undefined);
  return report;
}

/**
 * The reservoir upstream of a place, when the place is beside a river one empties into.
 * The bulletin is read only for such places.
 */
async function riverExposureFor(deps: ServiceDependencies, point: Point, options: ContextOptions): Promise<RiverExposure | undefined> {
  let nearest: { link: (typeof DOWNSTREAM)[number]; distanceMetres: number } | undefined;
  for (const link of DOWNSTREAM) {
    const distanceMetres = nearestNamedWater(WATER_MAP, point, link.pattern);
    if (distanceMetres !== undefined && distanceMetres <= RIVER_REACH_METRES && (nearest === undefined || distanceMetres < nearest.distanceMetres)) {
      nearest = { link, distanceMetres };
    }
  }
  if (nearest === undefined) return undefined;
  const found = nearest;
  const report = await optional('RESERVOIR', () => reservoirsFor(deps, options.date), options.missing);
  const reading = report?.readings.find((candidate) => candidate.name === found.link.reservoir);
  if (report === undefined || reading === undefined) return undefined;
  return { reading, label: found.link.label, river: found.link.river, distanceMetres: found.distanceMetres, asOn: report.asOn };
}

export async function terrainFor(deps: ServiceDependencies, point: Point): Promise<Terrain> {
  const known = await deps.repository.getTerrain(point);
  if (known !== undefined) return known;
  const terrain = await deps.fetchTerrain(point);
  await deps.repository.saveTerrain(point, terrain);
  return terrain;
}

/**
 * The nearest water to a place outside Chennai: null when none is within a kilometre,
 * undefined when the map could not be read. A failed lookup is not stored, so the next
 * visitor tries again.
 */
async function waterOutsideChennai(deps: ServiceDependencies, point: Point, options: ContextOptions): Promise<NearestWater | null | undefined> {
  const known = await deps.repository.getNearbyWater(point);
  if (known !== undefined || !options.lookUpWater || deps.fetchNearbyWater === undefined) return known;
  const fetchNearbyWater = deps.fetchNearbyWater.bind(undefined, point);
  const map = await optional('WATER', fetchNearbyWater, options.missing);
  if (map === undefined) return undefined;
  const nearest = nearestWater(map, point) ?? null;
  await deps.repository.saveNearbyWater(point, nearest);
  return nearest;
}

export async function catchmentFor(deps: ServiceDependencies, point: Point, missing: MissingInputs): Promise<Catchment | undefined> {
  if (deps.fetchCatchment === undefined) return undefined;
  const known = await deps.repository.getCatchment(point);
  if (known !== undefined) return known;
  const traced = await optional('CATCHMENT', deps.fetchCatchment.bind(undefined, point), missing);
  if (traced !== undefined) await deps.repository.saveCatchment(point, traced);
  return traced;
}

/** Gathers every part of a place's context, in parallel where the parts are independent. */
export async function gatherContext(deps: ServiceDependencies, point: Point, options: ContextOptions): Promise<PlaceContext> {
  const live = options.date === undefined;
  const city = cityAt(point, deps.cities);
  const mapped = city !== undefined;
  const day = options.date ?? new Date(deps.now().getTime() + 19_800_000).toISOString().slice(0, 10);
  // Avoid leaking the flood being replayed (or later events) into its own predictors.
  const history = city?.history && city.history.through < day && isInsideMap(city.history, point) ? city.history : undefined;
  const [terrain, riverExposure, searched, catchment] = await Promise.all([
    options.terrain ?? terrainFor(deps, point),
    city?.id === CHENNAI.id ? riverExposureFor(deps, point, options) : Promise.resolve(undefined),
    mapped ? Promise.resolve(undefined) : waterOutsideChennai(deps, point, options),
    catchmentFor(deps, point, options.missing),
  ]);
  // The tide matters only to low ground; the marine forecast is not asked for anywhere else.
  const low = live && terrain.elevation <= TIDAL_GROUND_METRES;
  const seaLevel = !low
    ? undefined
    : options.seaLevel !== undefined
      ? (options.seaLevel ?? undefined)
      : deps.fetchSeaLevel === undefined
        ? undefined
        : await optional('SEA_LEVEL', deps.fetchSeaLevel.bind(undefined, point), options.missing);
  const water = city ? nearestWater(city.water, point) : (searched ?? undefined);
  const floodedStreetMetres = history ? nearestFloodedStreet(history, point) : undefined;
  const historyHits = history ? historyBoundaryHits(history, point, floodedStreetMetres) : 0;
  return {
    terrain,
    mapped,
    ...(city && { cityId: city.id, cityRevision: city.revision, waterSource: city.water.source }),
    ...(history && { historyThrough: history.through, historySource: history.source }),
    ...(searched === undefined ? {} : { waterSearched: true }),
    ...(water === undefined ? {} : { nearestWater: water }),
    ...(floodedStreetMetres === undefined ? {} : { floodedStreetMetres }),
    ...(historyHits > 0 ? { historyHits } : {}),
    ...(riverExposure === undefined ? {} : { riverExposure }),
    ...(catchment === undefined ? {} : { catchment }),
    ...(seaLevel === undefined ? {} : { seaLevel }),
  };
}

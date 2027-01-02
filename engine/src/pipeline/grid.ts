/**
 * The hourly grid job, the read path built for a flood-day surge.
 *
 * Assessing a place on request costs a weather call, so a city opening the app at once
 * would exhaust both the API's rate limit and the weather source's. The grid turns that
 * around: one job assesses a regular grid over the city every hour and stores the result
 * as one document, which the API serves with cache headers so a CDN answers almost every
 * read. A request for a single street still gets the full assessment with evidence.
 *
 * Pipeline per run:
 *   1. lay out cells `stepDegrees` apart over the bounds
 *   2. group cells by weather-model cell (`WEATHER_CELL_DEGREES`) and fetch rain once per group
 *      (with the stale fallback of pipeline/rain.ts), plus the sea level once per group
 *   3. per cell, gather context (cached forever after the first run) and run the rules
 *   4. store the grid; cells whose terrain is not fetched yet are counted as pending
 *
 * The first runs fetch terrain for every cell. `newPlacesPerRun` caps that work so a run
 * fits the function's time limit; the grid fills over the first few hours and is complete
 * from then on.
 */
import { assess, RULES_VERSION } from '../core/assess.ts';
import { validateGrid } from '../data/cities.ts';
import { CHENNAI, cityById, datasetKey } from '../data/reference.ts';
import { TIDAL_GROUND_METRES } from '../core/tide.ts';
import type { Grid, GridCell, Point, SeaLevel } from '../core/types.ts';
import type { ServiceDependencies } from '../ports.ts';
import { gatherContext, terrainFor } from './context.ts';
import { MissingInputs, optional } from './optional.ts';
import { liveRain, type RainInput } from './rain.ts';

export interface GridBounds {
  readonly south: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
}

/** Greater Chennai Corporation and its edges. */
export const CHENNAI_BOUNDS: GridBounds = { south: 12.86, west: 80.12, north: 13.22, east: 80.32 };
export const GRID_STEP_DEGREES = 0.01;
/** About the resolution of the weather models behind the forecast. */
export const WEATHER_CELL_DEGREES = 0.1;
export const NEW_PLACES_PER_RUN = 250;
export const LIVE_GRID = 'LIVE';

export interface GridOptions {
  readonly city?: string;
  readonly bounds?: GridBounds;
  readonly stepDegrees?: number;
  readonly newPlacesPerRun?: number;
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

export function gridPoints(bounds: GridBounds, step: number): Point[] {
  validateGrid({ ...bounds, step });
  const points: Point[] = [];
  const rows = Math.floor((bounds.north - bounds.south) / step + 1e-9);
  const cols = Math.floor((bounds.east - bounds.west) / step + 1e-9);
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c <= cols; c += 1) points.push({ lat: round5(bounds.south + r * step), lon: round5(bounds.west + c * step) });
  }
  return points;
}

function weatherCell(point: Point): string {
  return `${String(Math.round(point.lat / WEATHER_CELL_DEGREES))}:${String(Math.round(point.lon / WEATHER_CELL_DEGREES))}`;
}

function centreOf(points: readonly Point[]): Point {
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lon = points.reduce((sum, p) => sum + p.lon, 0) / points.length;
  return { lat: round5(lat), lon: round5(lon) };
}

export async function buildGrid(deps: ServiceDependencies, options: GridOptions = {}): Promise<Grid> {
  const now = deps.now();
  const city = options.city === undefined ? CHENNAI : cityById(options.city, deps.cities);
  const step = options.stepDegrees ?? city.grid.step;
  let budget = options.newPlacesPerRun ?? NEW_PLACES_PER_RUN;
  const groups = new Map<string, Point[]>();
  for (const point of gridPoints(options.bounds ?? city.grid, step)) {
    const key = weatherCell(point);
    groups.set(key, [...(groups.get(key) ?? []), point]);
  }

  const cells: GridCell[] = [];
  let pending = 0;
  let failed = 0;
  let stale = false;
  let from = '';
  let windowStarts: readonly string[] = [];

  for (const points of groups.values()) {
    const centre = centreOf(points);
    let rain: RainInput;
    try {
      rain = await liveRain(deps, centre, now);
    } catch (error) {
      console.error('Grid could not read the weather for an area', { centre, error });
      failed += points.length;
      await deps.pause?.();
      continue;
    }
    if (rain.staleSince !== undefined) stale = true;
    let seaLevel: SeaLevel | null | undefined;
    for (const point of points) {
      try {
        let terrain = await deps.repository.getTerrain(point);
        if (terrain === undefined) {
          if (budget <= 0) {
            pending += 1;
            continue;
          }
          budget -= 1;
          await deps.pause?.();
          terrain = await terrainFor(deps, point);
        }
        const missing = new MissingInputs();
        // Fetch the tide once per area, including on the first run for a new low cell.
        if (seaLevel === undefined && terrain.elevation <= TIDAL_GROUND_METRES) {
          const fetchSeaLevel = deps.fetchSeaLevel;
          seaLevel = fetchSeaLevel === undefined ? null : ((await optional('SEA_LEVEL', () => fetchSeaLevel(centre), missing)) ?? null);
        }
        const context = await gatherContext(deps, point, { terrain, lookUpWater: false, missing, seaLevel: seaLevel ?? null });
        const assessment = assess({ point, series: rain.rain.series, nowIndex: rain.rain.nowIndex, basis: 'FORECAST', ...context });
        if (assessment.windows.length !== 8 || (from && assessment.from !== from)) throw new Error('Incomplete or misaligned hours');
        from = assessment.from;
        windowStarts = assessment.windows.map((window) => window.start);
        cells.push({
          lat: point.lat,
          lon: point.lon,
          level: assessment.level,
          timeline: assessment.windows.map((window) => window.level),
          factors: assessment.factors.map((factor) => factor.id),
        });
      } catch (error) {
        console.error('Grid could not assess a cell', { point, error });
        failed += 1;
      }
    }
    await deps.pause?.();
  }

  const grid: Grid = { cityId: city.id, cityRevision: city.revision, rulesVersion: RULES_VERSION,
    from, generatedAt: now.toISOString(), stepDegrees: step, windowStarts, cells, pending, failed, stale };
  if (cells.length > 0) await deps.repository.saveGrid(datasetKey(city, LIVE_GRID), grid);
  return grid;
}

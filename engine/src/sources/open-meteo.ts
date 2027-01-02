import { ringAround } from '../core/geo.ts';
import type { HourlyRain, Point, RainSource, SeaLevel, Terrain } from '../core/types.ts';
import type { CheckedHour } from '../core/verify.ts';

/**
 * Rain and terrain from Open-Meteo (https://open-meteo.com), which serves weather model
 * output and the Copernicus 90 m elevation model without an API key.
 */

const TIMEZONE = 'Asia%2FKolkata';
const SURROUNDINGS_RADIUS_METRES = 1000;
const SURROUNDINGS_SAMPLES = 8;
const PAST_DAYS = 3;

interface HourlyResponse {
  readonly hourly?: { readonly time: readonly string[] } & Record<string, readonly (number | null)[] | readonly string[]>;
  readonly error?: boolean;
  readonly reason?: string;
}

const RETRY_DELAYS_MS = [1200, 3500];

/**
 * Open-Meteo's free tier refuses too many requests at once and more than a set number a
 * minute. Every call goes through one queue: at most MAX_IN_FLIGHT at a time, started at
 * least SPACING_MS apart, about 400 a minute. A city snapshot then takes a little longer
 * instead of failing half its places.
 */
const MAX_IN_FLIGHT = 2;
const SPACING_MS = 150;
let inFlight = 0;
let nextStart = 0;
const queue: (() => void)[] = [];

async function takeSlot(): Promise<void> {
  while (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((resolve) => queue.push(resolve));
  inFlight += 1;
  const now = Date.now();
  const wait = nextStart - now;
  nextStart = Math.max(now, nextStart) + SPACING_MS;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

function releaseSlot(): void {
  inFlight -= 1;
  queue.shift()?.();
}

/**
 * Open-Meteo now and then answers that it is overloaded or busy, or times out. Those clear
 * within seconds, so the request is tried up to three times. Its per-minute limit is not
 * retried: waiting it out would take longer than a caller should, and the pipeline falls
 * back to the last forecast instead.
 */
async function getJson<T>(url: string): Promise<T> {
  let failure: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    await takeSlot();
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const body = (await response.json()) as T & { error?: boolean; reason?: string };
      if (response.ok && body.error !== true) return body;
      const reason = body.reason ?? `status ${String(response.status)}`;
      failure = new Error(`Open-Meteo refused the request: ${reason}`);
      const transient = /overloaded|concurrent/i.test(reason) || response.status >= 500;
      if (!transient) break;
    } catch (error) {
      failure = error;
    } finally {
      releaseSlot();
    }
    const delay = RETRY_DELAYS_MS[attempt];
    if (delay !== undefined) await new Promise((resolve) => setTimeout(resolve, delay));
  }
  throw failure;
}

function coordinates(point: Point): string {
  return `latitude=${point.lat.toFixed(5)}&longitude=${point.lon.toFixed(5)}`;
}

function hourlySeries(body: HourlyResponse, variable: string): (number | null)[] {
  return ((body.hourly?.[variable] as readonly (number | null)[] | undefined) ?? []).slice();
}

export interface RainSeries {
  readonly series: HourlyRain[];
  /** Index of the hour the assessment starts from. */
  readonly nowIndex: number;
  readonly source?: RainSource;
}

/**
 * The rain model, named rather than left to the provider's default, so every answer can say
 * which model it rests on and a replay can be reproduced (docs/accuracy/decision-log.md, D-001).
 *
 * ECMWF IFS HRES at about 9 km is what Open-Meteo's default already resolves to over India
 * (checked by matching grid cells on 2026-12-06); asking for it by name makes that a
 * decision instead of an accident.
 */
export const FORECAST_MODEL = 'ecmwf_ifs';
const FORECAST_RESOLUTION_KM = 9;
/** IFS analyses in the archive start in 2017; earlier replays use ERA5, at about 31 km. */
export const IFS_ARCHIVE_FROM = '2017-01-01';
const ERA5_RESOLUTION_KM = 31;
/**
 * A gap of up to this many hours is filled from its neighbours. Longer, the request fails,
 * so the pipeline falls back to a kept forecast instead of reading missing rain as dry.
 */
export const MAX_FILLED_GAP_HOURS = 3;

/** The hours the rules read: three days before the assessment starts and two after. */
const READ_BEFORE = PAST_DAYS * 24;
const READ_AFTER = 48;

interface Filled {
  readonly series: HourlyRain[];
  readonly gapHours: number;
  readonly longestGap: number;
}

/**
 * Hourly rain with missing hours filled by the mean of the nearest hours on either side.
 * Missing rain is never zero: a gap during a storm would otherwise read as a dry spell.
 */
export function fillGaps(times: readonly string[], values: readonly (number | null)[], from: number, to: number): Filled {
  let gapHours = 0;
  let longestGap = 0;
  let run = 0;
  const series = times.map((time, i) => {
    const value = values[i];
    if (value !== null && value !== undefined) {
      run = 0;
      return { time, mm: value };
    }
    if (i >= from && i < to) {
      gapHours += 1;
      run += 1;
      longestGap = Math.max(longestGap, run);
    }
    let before: number | undefined;
    for (let j = i - 1; j >= 0 && before === undefined; j -= 1) before = values[j] ?? undefined;
    let after: number | undefined;
    for (let j = i + 1; j < values.length && after === undefined; j += 1) after = values[j] ?? undefined;
    const known = [before, after].filter((v): v is number => v !== undefined);
    return { time, mm: known.length === 0 ? 0 : Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) / 10 };
  });
  return { series, gapHours, longestGap };
}

interface CellResponse extends HourlyResponse {
  readonly latitude?: number;
  readonly longitude?: number;
}

function rainFrom(body: CellResponse, nowAt: (series: readonly HourlyRain[]) => number, source: Omit<RainSource, 'cell' | 'gapHours'>, what: string): RainSeries {
  const times = (body.hourly?.time ?? []).slice();
  const values = hourlySeries(body, 'precipitation');
  const unfilled = times.map((time) => ({ time, mm: 0 }));
  const nowIndex = nowAt(unfilled);
  if (nowIndex < 0) throw new Error(`The ${what} does not cover the hour asked for`);
  if (nowIndex < READ_BEFORE || times.length < nowIndex + READ_AFTER || values.length < nowIndex + READ_AFTER) {
    throw new Error(`The ${what} does not cover 72 previous and 48 following hours`);
  }
  if (body.latitude === undefined || body.longitude === undefined || !Number.isFinite(body.latitude) ||
      !Number.isFinite(body.longitude) || Math.abs(body.latitude) > 90 || Math.abs(body.longitude) > 180) {
    throw new Error('Weather service returned an invalid model cell');
  }
  for (let i = 0; i < times.length; i++) {
    const stamp = times[i];
    const instant = Date.parse(stamp + 'Z');
    if (!Number.isFinite(instant) || new Date(instant).toISOString().slice(0,16) !== stamp ||
        (i > 0 && instant - Date.parse(times[i-1] + 'Z') !== 3_600_000)) {
      throw new Error('Weather service returned missing or repeated hours');
    }
    const mm = values[i];
    if (mm !== null && mm !== undefined && (!Number.isFinite(mm) || mm < 0)) throw new Error('Invalid precipitation');
  }
  const filled = fillGaps(times, values, Math.max(0, nowIndex - READ_BEFORE), nowIndex + READ_AFTER);
  if (filled.longestGap > MAX_FILLED_GAP_HOURS) {
    throw new Error(`The ${what} from ${source.model} is missing ${String(filled.gapHours)} hours of rain, ${String(filled.longestGap)} in a row`);
  }
  return {
    series: filled.series,
    nowIndex,
    source: { ...source, cell: { lat: body.latitude, lon: body.longitude }, gapHours: filled.gapHours },
  };
}

/** Three days of rain already fallen followed by the forecast, with the current hour located. */
export async function fetchForecast(point: Point, now: Date): Promise<RainSeries> {
  const body = await getJson<CellResponse>(
    `https://api.open-meteo.com/v1/forecast?${coordinates(point)}&hourly=precipitation&models=${FORECAST_MODEL}&past_days=${String(PAST_DAYS)}&forecast_days=3&timezone=${TIMEZONE}`,
  );
  const current = chennaiHour(now);
  return rainFrom(
    body,
    (series) => series.findIndex((hour) => hour.time === current),
    { provider: 'Open-Meteo', dataset: 'FORECAST', model: FORECAST_MODEL, resolutionKm: FORECAST_RESOLUTION_KM },
    'forecast',
  );
}

/**
 * Rain from the historical record around a past date, laid out like a forecast so the same
 * assessment runs on it. The assessment starts at midnight on `date`. From 2017 the record is
 * the IFS analysis at 9 km; before, ERA5 at 31 km, which is far too smooth for city storms:
 * in the 24 hours to 08:30 on 2 December 2015 it gives 51 mm over Chennai where IMD
 * reported 345 mm
 * (docs/accuracy/decision-log.md, D-003). Each answer names which it used.
 */
export async function fetchReplay(point: Point, date: string): Promise<RainSeries> {
  const start = shiftDate(date, -PAST_DAYS);
  const end = shiftDate(date, 2);
  const ifs = date >= IFS_ARCHIVE_FROM;
  const model = ifs ? 'ecmwf_ifs' : 'era5';
  const body = await getJson<CellResponse>(
    `https://archive-api.open-meteo.com/v1/archive?${coordinates(point)}&start_date=${start}&end_date=${end}&hourly=precipitation&models=${model}&timezone=${TIMEZONE}`,
  );
  return rainFrom(
    body,
    (series) => series.findIndex((hour) => hour.time === `${date}T00:00`),
    ifs
      ? { provider: 'Open-Meteo', dataset: 'ANALYSIS', model, resolutionKm: FORECAST_RESOLUTION_KM }
      : { provider: 'Open-Meteo', dataset: 'REANALYSIS', model, resolutionKm: ERA5_RESOLUTION_KM },
    'historical record',
  );
}

/** The height of a place and of the ground a kilometre around it. */
export async function fetchTerrain(point: Point): Promise<Terrain> {
  const points = [point, ...ringAround(point, SURROUNDINGS_RADIUS_METRES, SURROUNDINGS_SAMPLES)];
  const body = await getJson<{ elevation: number[] }>(
    `https://api.open-meteo.com/v1/elevation?latitude=${points.map((p) => p.lat.toFixed(5)).join(',')}&longitude=${points.map((p) => p.lon.toFixed(5)).join(',')}`,
  );
  const [elevation, ...surroundings] = body.elevation;
  if (elevation === undefined || body.elevation.length !== points.length || !body.elevation.every(Number.isFinite)) {
    throw new Error('Open-Meteo returned incomplete elevation data');
  }
  return { elevation, surroundings };
}

/** The ensemble the outlook is built from, named as it appears to a resident. */
export const ENSEMBLE_MODEL = 'ecmwf_ifs025';
export const ENSEMBLE_LABEL = 'ECMWF ensemble forecast';

export interface Ensemble {
  readonly model: string;
  /** Each member's rain, hour by hour, keyed by local time. */
  readonly members: ReadonlyMap<string, number>[];
}

/**
 * Every member of the ECMWF ensemble: 50 perturbed runs and the control run, each started
 * from slightly different conditions. Where they agree the forecast is sure; where they
 * spread, it is not.
 */
export async function fetchEnsemble(point: Point): Promise<Ensemble> {
  const body = await getJson<HourlyResponse>(
    `https://ensemble-api.open-meteo.com/v1/ensemble?${coordinates(point)}&hourly=precipitation&models=${ENSEMBLE_MODEL}&forecast_days=4&timezone=${TIMEZONE}`,
  );
  const times = body.hourly?.time ?? [];
  const names = Object.keys(body.hourly ?? {}).filter((key) => key === 'precipitation' || key.startsWith('precipitation_member'));
  const members = names.map((name) => {
    const values = hourlySeries(body, name);
    const member = new Map<string, number>();
    times.forEach((time, i) => {
      const value = values[i];
      if (value !== null && value !== undefined && Number.isFinite(value) && value >= 0) member.set(time, value);
    });
    return member;
  });
  if (members.length === 0) throw new Error('The ensemble returned no members');
  return { model: ENSEMBLE_LABEL, members };
}

/**
 * Forecast sea level, tide included, from the nearest sea cell of Open-Meteo's marine
 * model. Undefined for a place with no sea cell near it: the service answers with nothing
 * for points well inland.
 */
export async function fetchSeaLevel(point: Point): Promise<SeaLevel | undefined> {
  const body = await getJson<HourlyResponse>(
    `https://marine-api.open-meteo.com/v1/marine?${coordinates(point)}&hourly=sea_level_height_msl&forecast_days=4&timezone=${TIMEZONE}`,
  );
  const levels = hourlySeries(body, 'sea_level_height_msl');
  const hours = (body.hourly?.time ?? []).flatMap((time, i) => {
    const metres = levels[i];
    return metres === null || metres === undefined || !Number.isFinite(metres) ? [] : [{ time, metres }];
  });
  return hours.length === 0 ? undefined : { hours };
}

/**
 * For each recent hour, the rain that fell and the rain that had been forecast for that
 * hour one day earlier. Open-Meteo keeps earlier model runs, which is what makes it
 * possible to check a forecast after the fact.
 */
export async function fetchForecastHistory(point: Point, days: number): Promise<CheckedHour[]> {
  const body = await getJson<HourlyResponse>(
    `https://previous-runs-api.open-meteo.com/v1/forecast?${coordinates(point)}&hourly=precipitation,precipitation_previous_day1&past_days=${String(days)}&forecast_days=1&timezone=${TIMEZONE}`,
  );
  const observed = hourlySeries(body, 'precipitation');
  const dayAhead = hourlySeries(body, 'precipitation_previous_day1');
  return (body.hourly?.time ?? []).map((time, i) => ({
    time,
    observedMm: observed[i] ?? null,
    dayAheadMm: dayAhead[i] ?? null,
  }));
}

/** The current hour in Chennai as `YYYY-MM-DDTHH:00`. India has no daylight saving. */
export function chennaiHour(now: Date): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 13) + ':00';
}

export function shiftDate(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

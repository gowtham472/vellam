import { millionLitres, UPSTREAM_KM2 } from './catchment.ts';
import { median } from './geo.ts';
import { burstWithin, classifyDailyRain, describeRainClass, IMD_CLASSIFICATION_URL, rainBefore, rankOfRainClass, roundMm } from './rain.ts';
import { reservoirFactor, reservoirFloor, type RiverExposure } from './reservoirs.ts';
import { highestSea, highTideMark } from './tide.ts';
import { atHistoryBoundary, FLOODED_AREA_METRES, HISTORY_PROBE_METRES, HISTORY_PROBES } from './water.ts';
import type {
  Assessment,
  Decision,
  Catchment,
  Evidence,
  Factor,
  HourlyRain,
  Level,
  NearestWater,
  Point,
  RainClass,
  RainWindow,
  SeaLevel,
  Susceptibility,
  Terrain,
} from './types.ts';

/**
 * The thresholds below are judgements, not published standards. They are named constants so
 * the backtest in `engine/scripts/backtest.ts` measures exactly these values, and so anyone
 * who disagrees can change one number and rerun it.
 *
 * The two flood-history distances were set by measurement: 60 m reaches 25% of random
 * points in the core city and 200 m reaches 62%, whereas the first values tried, 150 m and
 * 400 m, reached 52% and 79% and so marked most of Chennai.
 *
 * The two height differences are large on purpose. The elevation model is a 90 m grid of
 * the surface, rooftops included, so differences of a few metres in a built-up area are
 * noise; a first version using 2 m and 3 m described Velachery as raised ground.
 */
export const FLOODED_STREET_METRES = 60;
export { FLOODED_AREA_METRES };
export const RAISED_GROUND_METRES = 10;
export const LOW_GROUND_METRES = 5;
export const DEPRESSION_METRES = 5;
export const NEAR_WATER_METRES = 300;
export const BESIDE_WATER_METRES = 100;
export const SATURATION_HOURS = 72;
/**
 * IMD's lower bound for very heavy rain, reused as the point where ground counts as soaked.
 * The heavy rain bound, 64.5 mm, was tried first: replaying 15 October 2024 it marked every
 * locality as soaked after one wet day and rated 47 of 65 HIGH.
 */
export const SATURATION_MM = 115.6;

/**
 * Rain in three hours at which street drains are taken to overflow whatever the day's total.
 * A judgement, like the other thresholds: 50 mm in three hours is well past what city storm
 * drains are generally built to carry. A window with such a burst counts as heavy rain at
 * least. Change it here and rerun the backtest.
 */
export const BURST_3H_MM = 50;
const BURST_HOURS = 3;

/**
 * The version of these rules. It changes with any threshold, weight or table, and every
 * assessment records it, so a result can be traced to the rules that made it. Each change
 * is an entry in docs/accuracy/decision-log.md.
 */
export const RULES_VERSION = '2027.01.3';

const WINDOW_HOURS = 6;
const WINDOW_COUNT = 8;
const LEVELS: readonly Level[] = ['LOW', 'WATCH', 'HIGH', 'SEVERE'];

/**
 * How rain and place combine. Rows are IMD's 24 hour rain classes; columns are how
 * exposed the place is. Rain alone can raise the level, the place alone cannot: a low
 * street under a dry sky is not at risk today.
 */
const LEVEL_TABLE: Record<RainClass, Record<Susceptibility, Level>> = {
  LIGHT: { NONE: 'LOW', SOME: 'LOW', HIGH: 'LOW' },
  MODERATE: { NONE: 'LOW', SOME: 'LOW', HIGH: 'WATCH' },
  HEAVY: { NONE: 'WATCH', SOME: 'WATCH', HIGH: 'HIGH' },
  VERY_HEAVY: { NONE: 'WATCH', SOME: 'HIGH', HIGH: 'SEVERE' },
  EXTREMELY_HEAVY: { NONE: 'HIGH', SOME: 'SEVERE', HIGH: 'SEVERE' },
};

export function levelFor(rainClass: RainClass, susceptibility: Susceptibility): Level {
  return LEVEL_TABLE[rainClass][susceptibility];
}

export interface AssessmentInput {
  readonly cityId?: string;
  readonly cityRevision?: string;
  readonly historyThrough?: string;
  readonly historySource?: string;
  readonly waterSource?: string;
  readonly point: Point;
  /** Hourly rain covering at least the 72 hours before `nowIndex` and the 48 hours after. */
  readonly series: readonly HourlyRain[];
  /** Index in `series` of the hour the assessment starts from. */
  readonly nowIndex: number;
  readonly basis: 'FORECAST' | 'REPLAY';
  readonly terrain: Terrain;
  /** False when the place is outside the area the Chennai maps cover. */
  readonly mapped: boolean;
  readonly nearestWater?: NearestWater;
  /** True when water near a place outside the Chennai maps was looked up in OpenStreetMap. */
  readonly waterSearched?: boolean;
  /** Metres to the nearest street marked as flooded in December 2015, when within a kilometre. */
  readonly floodedStreetMetres?: number;
  /** Number of surrounding probes within the standard historical flood radius. */
  readonly historyHits?: number;
  /** The reservoir upstream, when the place is beside a river one empties into. */
  readonly riverExposure?: RiverExposure;
  /** The land that drains towards the place, when its elevation could be traced. */
  readonly catchment?: Catchment;
  /** Forecast sea level, for a place low and near enough the sea for the tide to matter. */
  readonly seaLevel?: SeaLevel;
}

export function assess(input: AssessmentInput): Assessment {
  const { point, series, nowIndex, basis, terrain, mapped, nearestWater, floodedStreetMetres } = input;
  const rainOnly = rainWindows(series, nowIndex);
  const wettest = rainOnly.reduce<RawWindow | undefined>(
    (best, w) => (best === undefined || w.trailing24hMm > best.trailing24hMm ? w : best),
    undefined,
  );
  const historyLabel = input.cityId === undefined || input.cityId === 'chennai' ? 'in 2015' : 'in local records';
  const factors = placeFactors(terrain, nearestWater, floodedStreetMetres, historyLabel, input.historySource, input.waterSource);
  const reservoir = reservoirFactor(input.riverExposure);
  if (reservoir !== undefined) factors.push(reservoir);
  const soaked = saturationFactor(series, nowIndex, basis);
  if (soaked !== undefined) factors.push(soaked);
  const upstream = upstreamFactor(input.catchment, wettest?.trailing24hMm ?? 0, basis);
  if (upstream !== undefined) factors.push(upstream);
  const baseWeight = weightOf(factors);
  // A reference point just outside the cutoff can hide risk on neighbouring streets.
  // Only use the boundary check when there is no other factor. It cannot stack with
  // direct evidence, override raised terrain or turn HIGH into SEVERE.
  const hits = input.historyHits ?? 0;
  const boundary = mapped && factors.length === 0 && atHistoryBoundary(floodedStreetMetres) &&
    Number.isInteger(hits) && hits >= HISTORY_PROBES / 2 && hits <= HISTORY_PROBES;

  // A heavy release holds every window at its floor: the bulletin describes the river for
  // the whole period, not one six hour stretch of it.
  const floor = reservoirFloor(input.riverExposure);
  const highTide = input.seaLevel === undefined ? undefined : highTideMark(input.seaLevel);
  const windows: RainWindow[] = rainOnly.map((window) => {
    const sea = input.seaLevel === undefined ? undefined : highestSea(input.seaLevel, window.start, window.end);
    const rainClass = effectiveClass(window);
    const tideLocked =
      highTide !== undefined && sea !== undefined && sea >= highTide && rankOfRainClass(rainClass) >= rankOfRainClass('HEAVY');
    const fromRain = levelFor(rainClass, susceptibilityFromWeight(baseWeight + (tideLocked ? 1 : 0)));
    const usual = floor !== undefined && rank(floor.level) > rank(fromRain) ? floor.level : fromRain;
    const guarded = boundary && rainClass === 'VERY_HEAVY' && usual === 'WATCH';
    const level = guarded ? 'HIGH' : usual;
    const burst = rainClass !== window.rainClass;
    return { ...window, level, ...(guarded ? { historyHits: hits } : {}), ...(tideLocked ? { tideLocked: true } : {}), ...(burst ? { burst: true as const } : {}) };
  });
  const locked = windows.find((window) => window.tideLocked === true);
  if (locked !== undefined) factors.push(tideFactor(locked, windows.filter((window) => window.tideLocked === true).length));
  const susceptibility = susceptibilityFromWeight(weightOf(factors));
  const level = windows.reduce<Level>((worst, w) => (rank(w.level) > rank(worst) ? w.level : worst), 'LOW');
  const peak = level === 'LOW' ? undefined : windows.find((w) => w.level === level);

  const decisions = decisionsFor(windows, factors, wettest, baseWeight, floor === undefined ? undefined : floor.level, level);

  const evidence: Evidence[] = [];
  if (wettest !== undefined) evidence.push(rainEvidence(wettest, basis));
  const bursting = windows.find((window) => window.burst === true);
  if (bursting !== undefined) evidence.push(burstEvidence(bursting, basis));
  evidence.push(...factors.map((factor) => factor.evidence));
  if (!mapped) {
    evidence.push({
      source: 'MAP',
      statement:
        input.waterSearched === true
          ? 'There is no local flood history for this place. Water within 1 km was read from OpenStreetMap'
          : 'There is no local flood history for this place. The map of water nearby could not be read, so distance to water was not assessed',
    });
  } else if (input.cityId && !input.historyThrough) {
    evidence.push({ source: 'HISTORY', statement: 'No earlier flood record covers this location and date. Flood history was excluded' });
  }
  const risky = factors.filter((factor) => factor.weight > 0).length;
  const rainLevel = levelFor(wettest?.rainClass ?? 'LIGHT', susceptibility);
  if (windows.some((window) => window.historyHits !== undefined)) {
    evidence.push({
      source: 'HISTORY',
      statement: `The nearest street marked flooded ${historyLabel} is ${floodedStreetMetres} m away. At ${hits} of ${HISTORY_PROBES} points ${HISTORY_PROBE_METRES} m around this location, a marked street is within ${FLOODED_AREA_METRES} m. With very heavy rain, Vellam raises WATCH to HIGH as a precaution. This does not confirm flooding here`,
      link: input.historySource ?? FLOOD_HISTORY_URL,
    });
  } else {
    evidence.push(judgementEvidence(wettest?.rainClass ?? 'LIGHT', risky, rainLevel));
  }
  if (floor !== undefined && rank(floor.level) > rank(rainLevel)) evidence.push(floor.evidence);

  return {
    point,
    from: series[nowIndex]?.time ?? '',
    basis,
    level,
    ...(peak === undefined ? {} : { peak }),
    windows,
    susceptibility,
    factors,
    evidence,
    terrain,
    ...(nearestWater === undefined ? {} : { nearestWater }),
    ...(floodedStreetMetres === undefined ? {} : { floodedStreetMetres }),
    mapped,
    ...(input.cityId && { cityId: input.cityId }),
    ...(input.cityRevision && { cityRevision: input.cityRevision }),
    ...(input.historyThrough && { historyThrough: input.historyThrough }),
    ...(input.waterSearched === true ? { waterSearched: true } : {}),
    ...(input.catchment === undefined ? {} : { catchment: input.catchment }),
    ...(input.seaLevel === undefined ? {} : { tidal: true }),
    decisions,
  };
}

/** The audit trail: each rule in the order it was applied, with the values it used. */
function decisionsFor(
  windows: readonly RainWindow[],
  factors: readonly Factor[],
  wettest: RawWindow | undefined,
  baseWeight: number,
  floor: Level | undefined,
  level: Level,
): Decision[] {
  const decisions: Decision[] = [];
  if (wettest !== undefined) {
    decisions.push({
      step: 'RAIN_CLASS',
      outcome: wettest.rainClass,
      inputs: { wettest24hMm: wettest.trailing24hMm, endingAt: wettest.end, scheme: 'IMD 24-hour classes' },
    });
  }
  for (const window of windows.filter((item) => item.burst === true)) {
    decisions.push({ step: 'BURST', outcome: 'treated as HEAVY', inputs: { window: window.start, burst3hMm: window.burst3hMm, thresholdMm: BURST_3H_MM } });
  }
  for (const factor of factors) {
    decisions.push({ step: 'FACTOR', outcome: factor.id, inputs: { weight: factor.weight, title: factor.title } });
  }
  decisions.push({ step: 'SUSCEPTIBILITY', outcome: susceptibilityFromWeight(baseWeight), inputs: { weight: baseWeight, highFrom: 2, someAt: 1 } });
  for (const window of windows.filter((item) => item.tideLocked === true)) {
    decisions.push({ step: 'TIDE_LOCK', outcome: '+1 weight for this window', inputs: { window: window.start } });
  }
  for (const window of windows) {
    decisions.push({
      step: 'WINDOW',
      outcome: window.level,
      inputs: {
        start: window.start, trailing24hMm: window.trailing24hMm, burst3hMm: window.burst3hMm, rainClass: effectiveClass(window),
        ...(window.historyHits === undefined ? {} : {
          historyHits: window.historyHits, historyProbes: HISTORY_PROBES, probeMetres: HISTORY_PROBE_METRES,
          historicalRadiusMetres: FLOODED_AREA_METRES, beforeHistoryCheck: 'WATCH',
        }),
      },
    });
  }
  if (floor !== undefined) decisions.push({ step: 'RESERVOIR_FLOOR', outcome: floor, inputs: { appliesTo: 'every window' } });
  decisions.push({ step: 'LEVEL', outcome: level, inputs: { rule: 'worst window', rulesVersion: RULES_VERSION } });
  return decisions;
}

function rank(level: Level): number {
  return LEVELS.indexOf(level);
}

/** Include a window-specific precaution in summaries without counting it twice as a location factor. */
export function assessmentReasons(assessment: Assessment): string[] {
  const reasons = assessment.factors.map((factor) => factor.title);
  if (assessment.windows.some((window) => window.historyHits !== undefined)) {
    reasons.push(assessment.cityId && assessment.cityId !== 'chennai'
      ? 'Very heavy rain near streets with recorded flooding' : 'Very heavy rain near streets marked flooded in 2015');
  }
  return reasons;
}

export const FLOOD_HISTORY_URL = 'https://github.com/osm-in/flood-map';

function placeFactors(terrain: Terrain, nearestWater: NearestWater | undefined, floodedStreetMetres: number | undefined,
  label: string, historySource = FLOOD_HISTORY_URL, waterSource = 'https://www.openstreetmap.org/copyright'): Factor[] {
  const factors: Factor[] = [];
  if (floodedStreetMetres !== undefined && floodedStreetMetres <= FLOODED_AREA_METRES) {
    const onStreet = floodedStreetMetres <= FLOODED_STREET_METRES;
    factors.push({
      id: 'FLOODED_BEFORE',
      title: onStreet ? `This street flooded ${label}` : `Streets nearby flooded ${label}`,
      weight: onStreet ? 2 : 1,
      evidence: {
        source: 'HISTORY',
        statement: `A street ${String(floodedStreetMetres)} m from here was marked flooded ${label}`,
        link: historySource,
      },
    });
  }
  if (terrain.elevation <= LOW_GROUND_METRES) {
    factors.push({
      id: 'LOW_GROUND',
      title: 'Low ground',
      weight: 1,
      evidence: {
        source: 'TERRAIN',
        statement: `The ground here is about ${String(terrain.elevation)} m above sea level, and water drains slowly from ground this close to sea level`,
      },
    });
  }
  if (terrain.surroundings.length > 0) {
    const around = median(terrain.surroundings);
    const drop = around - terrain.elevation;
    if (-drop >= RAISED_GROUND_METRES) {
      factors.push({
        id: 'RAISED_GROUND',
        title: 'On raised ground',
        weight: -1,
        evidence: {
          source: 'TERRAIN',
          statement: `This spot is ${String(-drop)} m above the ground within a kilometre of it, so water runs away from it`,
        },
      });
    }
    if (drop >= DEPRESSION_METRES) {
      factors.push({
        id: 'DEPRESSION',
        title: 'Lower than its surroundings',
        weight: 1,
        evidence: {
          source: 'TERRAIN',
          statement: `Ground within a kilometre is typically ${String(around)} m high and this spot is ${String(drop)} m lower, so water runs towards it`,
        },
      });
    }
  }
  if (nearestWater !== undefined && nearestWater.distanceMetres <= NEAR_WATER_METRES) {
    const label = nearestWater.name === '' ? `A ${nearestWater.kind}` : `${nearestWater.name} (${nearestWater.kind})`;
    factors.push({
      id: 'NEAR_WATER',
      title: 'Close to a water body',
      weight: nearestWater.distanceMetres <= BESIDE_WATER_METRES ? 2 : 1,
      evidence: {
        source: 'MAP',
        statement: `${label} is ${String(nearestWater.distanceMetres)} m away and can overflow or back up into nearby streets`,
        link: waterSource,
      },
    });
  }
  return factors;
}

function saturationFactor(series: readonly HourlyRain[], nowIndex: number, basis: 'FORECAST' | 'REPLAY'): Factor | undefined {
  const recent = rainBefore(series, nowIndex, SATURATION_HOURS);
  if (recent < SATURATION_MM) return undefined;
  return {
    id: 'SATURATED',
    title: 'Ground already soaked',
    weight: 1,
    evidence: {
      source: 'OBSERVED',
      statement: `${String(recent)} mm fell in the ${String(SATURATION_HOURS)} hours before ${basis === 'REPLAY' ? 'this point' : 'now'}, so the ground and drains have little room left`,
    },
  };
}

function weightOf(factors: readonly Factor[]): number {
  return factors.reduce<number>((sum, factor) => sum + factor.weight, 0);
}

function susceptibilityFromWeight(weight: number): Susceptibility {
  if (weight >= 2) return 'HIGH';
  return weight === 1 ? 'SOME' : 'NONE';
}

/**
 * Land draining towards a place brings the rain that falls on it. The volume assumes the
 * forecast for the place falls across its catchment, which is a few kilometres across at
 * most, inside one cell of the weather model.
 */
function upstreamFactor(catchment: Catchment | undefined, wettestMm: number, basis: 'FORECAST' | 'REPLAY'): Factor | undefined {
  if (catchment === undefined || catchment.areaKm2 < UPSTREAM_KM2) return undefined;
  const volume =
    wettestMm >= 1
      ? `. With ${String(wettestMm)} mm ${basis === 'FORECAST' ? 'forecast' : 'recorded'} in the wettest 24 hours, about ${String(millionLitres(catchment.areaKm2, wettestMm))} million litres of rain falls on that land`
      : '';
  return {
    id: 'UPSTREAM',
    title: 'Collects water from upstream',
    weight: 1,
    evidence: {
      source: 'CATCHMENT',
      statement: `About ${String(catchment.areaKm2)} km² of land within ${String(catchment.extentKm)} km drains towards this spot, traced from ground heights${volume}`,
    },
  };
}

function tideFactor(first: RainWindow, count: number): Factor {
  return {
    id: 'TIDE_LOCK',
    title: 'Heavy rain at high tide',
    weight: 1,
    evidence: {
      source: 'TIDE',
      statement: `The forecast sea level is near high tide while heavy rain falls in ${count === 1 ? 'the window' : `${String(count)} windows, the first`} starting ${formatHour(first.start)}. Drains and rivers empty slowly into a high sea, so water backs up into low streets`,
      link: 'https://open-meteo.com/en/docs/marine-weather-api',
    },
  };
}

type RawWindow = Omit<RainWindow, 'level' | 'tideLocked' | 'burst'>;

/** The IMD class of a window's 24 hours, raised to heavy when a burst would overflow the drains. */
function effectiveClass(window: RawWindow): RainClass {
  return window.burst3hMm >= BURST_3H_MM && rankOfRainClass(window.rainClass) < rankOfRainClass('HEAVY') ? 'HEAVY' : window.rainClass;
}

function burstEvidence(window: RainWindow, basis: 'FORECAST' | 'REPLAY'): Evidence {
  return {
    source: basis === 'FORECAST' ? 'FORECAST' : 'OBSERVED',
    statement: `${String(window.burst3hMm)} mm ${basis === 'FORECAST' ? 'is forecast' : 'fell'} within three hours in the window starting ${formatHour(window.start)}. Drains overflow on bursts like this, so Vellam treats it as heavy rain although the 24 hour total is lower`,
  };
}

function rainWindows(series: readonly HourlyRain[], nowIndex: number): RawWindow[] {
  const windows: RawWindow[] = [];
  for (let n = 0; n < WINDOW_COUNT; n += 1) {
    const startIndex = nowIndex + n * WINDOW_HOURS;
    const hours = series.slice(startIndex, startIndex + WINDOW_HOURS);
    const first = hours[0];
    if (first === undefined || hours.length < WINDOW_HOURS) break;
    const trailing24hMm = rainBefore(series, startIndex + WINDOW_HOURS, 24);
    const rainClass = classifyDailyRain(trailing24hMm);
    windows.push({
      start: first.time,
      end: addHours(first.time, WINDOW_HOURS),
      rainMm: roundMm(hours.reduce((sum, hour) => sum + hour.mm, 0)),
      peakMmPerHour: roundMm(Math.max(...hours.map((hour) => hour.mm))),
      burst3hMm: burstWithin(series, startIndex, startIndex + WINDOW_HOURS, BURST_HOURS),
      trailing24hMm,
      rainClass,
    });
  }
  return windows;
}

function rainEvidence(wettest: Pick<RainWindow, 'trailing24hMm' | 'end' | 'rainClass'>, basis: 'FORECAST' | 'REPLAY'): Evidence {
  const verb = basis === 'FORECAST' ? 'The forecast gives' : 'The record shows';
  return {
    source: basis === 'FORECAST' ? 'FORECAST' : 'OBSERVED',
    statement: `${verb} ${String(wettest.trailing24hMm)} mm in the 24 hours to ${formatHour(wettest.end)}. The India Meteorological Department calls that ${describeRainClass(wettest.rainClass)}`,
    link: IMD_CLASSIFICATION_URL,
  };
}

function judgementEvidence(rainClass: RainClass, factorCount: number, level: Level): Evidence {
  const place =
    factorCount === 0
      ? 'a place with none of the risk factors Vellam checks'
      : `a place with ${String(factorCount)} risk factor${factorCount === 1 ? '' : 's'}`;
  return {
    source: 'JUDGEMENT',
    statement: `Vellam rates ${describeRainClass(rainClass).split(' (')[0] ?? ''} on ${place} as ${level}. This rating is a rule of thumb, not a model of how water flows`,
  };
}

/** Adds whole hours to a local `YYYY-MM-DDTHH:00` time without involving time zones. */
export function addHours(time: string, hours: number): string {
  const [date = '', clock = '00:00'] = time.split('T');
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const moved = new Date(Date.UTC(year, month - 1, day, Number(clock.slice(0, 2)) + hours));
  return moved.toISOString().slice(0, 13) + ':00';
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** `2026-10-12T18:00` as `Mon 12 Oct, 6 PM`. */
export function formatHour(time: string): string {
  const [date = '', clock = '00:00'] = time.split('T');
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const hour = Number(clock.slice(0, 2));
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? '';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${weekday} ${String(day)} ${MONTHS[month - 1] ?? ''}, ${String(twelve)} ${hour < 12 ? 'AM' : 'PM'}`;
}

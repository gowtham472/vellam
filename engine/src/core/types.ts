export interface Point {
  readonly lat: number;
  readonly lon: number;
}

/** One hour of rain. `time` is local Chennai time, `YYYY-MM-DDTHH:00`, at the start of the hour. */
export interface HourlyRain {
  readonly time: string;
  readonly mm: number;
}

/** The India Meteorological Department's names for rain measured over 24 hours. */
export type RainClass = 'LIGHT' | 'MODERATE' | 'HEAVY' | 'VERY_HEAVY' | 'EXTREMELY_HEAVY';

export type Level = 'LOW' | 'WATCH' | 'HIGH' | 'SEVERE';

/** Where a fact came from, so a reader can tell a measurement from a forecast from a judgement. */
export type EvidenceSource =
  | 'FORECAST'
  | 'ENSEMBLE'
  | 'OBSERVED'
  | 'TERRAIN'
  | 'CATCHMENT'
  | 'TIDE'
  | 'MAP'
  | 'HISTORY'
  | 'RESERVOIR'
  | 'REPORT'
  | 'JUDGEMENT';

export interface Evidence {
  readonly source: EvidenceSource;
  readonly statement: string;
  readonly link?: string;
}

/** Ground heights around a place, in metres above sea level. */
export interface Terrain {
  readonly elevation: number;
  /** Heights sampled on a circle of about one kilometre around the place. */
  readonly surroundings: readonly number[];
}

export interface NearestWater {
  readonly name: string;
  readonly kind: string;
  readonly distanceMetres: number;
}

/**
 * The land that drains towards a place, traced over a square of elevation samples centred
 * on it. The square bounds what can be found: a catchment reaching past its edge is cut
 * there, so `areaKm2` is a lower bound.
 */
export interface Catchment {
  readonly areaKm2: number;
  /** Width of the square of samples it was traced over, in kilometres. */
  readonly extentKm: number;
}

/** Forecast sea level near a coastal place, hour by hour, including the tide. */
export interface SeaLevel {
  readonly hours: readonly { readonly time: string; readonly metres: number }[];
}

export type FactorId =
  | 'FLOODED_BEFORE'
  | 'RESERVOIR'
  | 'LOW_GROUND'
  | 'DEPRESSION'
  | 'NEAR_WATER'
  | 'SATURATED'
  | 'RAISED_GROUND'
  | 'UPSTREAM'
  | 'TIDE_LOCK';

/**
 * Something about the place, or the days before, that changes what the same rain does.
 * A positive weight makes flooding more likely; raised ground carries a negative one.
 */
export interface Factor {
  readonly id: FactorId;
  readonly title: string;
  readonly weight: -1 | 1 | 2;
  readonly evidence: Evidence;
}

export type Susceptibility = 'NONE' | 'SOME' | 'HIGH';

export interface RainWindow {
  readonly start: string;
  readonly end: string;
  readonly rainMm: number;
  readonly peakMmPerHour: number;
  /** The most rain in any three hours ending inside this window. */
  readonly burst3hMm: number;
  /**
   * True when a burst of rain treated this window as heavy although its 24 hour total was
   * lower: drains overflow on intensity, whatever the day's total.
   */
  readonly burst?: true;
  /** Rain in the 24 hours ending when this window ends, which is what IMD's classes measure. */
  readonly trailing24hMm: number;
  readonly rainClass: RainClass;
  readonly level: Level;
  /** True when heavy rain in this window meets high tide, so drains cannot empty into the sea. */
  readonly tideLocked?: boolean;
  /** Nearby history supported a cautious HIGH rating in this very wet window. */
  readonly historyHits?: number;
}

/** The chance, from 0 to 1, that a window reaches each level or worse. */
export interface LevelChances {
  readonly WATCH: number;
  readonly HIGH: number;
  readonly SEVERE: number;
}

/**
 * The same rules run on every member of a weather ensemble: many forecast runs started
 * from slightly different conditions. The share of runs reaching a level is its chance.
 */
export interface Outlook {
  readonly model: string;
  readonly members: number;
  /** For the whole 48 hours: the chance that any window reaches each level. */
  readonly overall: LevelChances;
  readonly windows: readonly { readonly start: string; readonly chances: LevelChances }[];
}

export interface Assessment {
  readonly cityId?: string;
  readonly cityRevision?: string;
  readonly historyThrough?: string;
  readonly point: Point;
  /** Local time the assessment starts from. For a replay, the start of the replayed day. */
  readonly from: string;
  readonly basis: 'FORECAST' | 'REPLAY';
  readonly level: Level;
  /** The first window that reaches the overall level, when that level is above LOW. */
  readonly peak?: RainWindow;
  readonly windows: readonly RainWindow[];
  readonly susceptibility: Susceptibility;
  readonly factors: readonly Factor[];
  readonly evidence: readonly Evidence[];
  readonly terrain: Terrain;
  readonly nearestWater?: NearestWater;
  /** Metres to the nearest street residents marked as flooded in December 2015, when within a kilometre. */
  readonly floodedStreetMetres?: number;
  /** False when the place is outside the area the Chennai maps cover. */
  readonly mapped: boolean;
  /** True when water near a place outside the Chennai maps was looked up in OpenStreetMap. */
  readonly waterSearched?: boolean;
  /** True when neighbours' reports of water, not the forecast, set the level. */
  readonly raisedByReports?: boolean;
  /** The land that drains towards the place, when its elevation could be traced. */
  readonly catchment?: Catchment;
  /** True when the place is low and near enough the sea for the tide to hold water back. */
  readonly tidal?: boolean;
  /** How likely each level is across a weather ensemble. Live forecasts only. */
  readonly outlook?: Outlook;
  /** Present only when the answer rests on less than every source: what was stale or missing. */
  readonly quality?: DataQuality;
  /** Where the data came from and which version of the rules judged it. */
  readonly provenance?: Provenance;
  /** Every rule that fired, in order, with the values it used: the answer's audit trail. */
  readonly decisions?: readonly Decision[];
}

/** Where an assessment's rain came from. Recorded on every answer so a result can be traced and reproduced. */
export interface RainSource {
  readonly imdDays?: readonly { date: string; lat: number; lon: number; mm: number; modelMm: number }[];
  readonly provider: 'Open-Meteo';
  /** FORECAST from a live model run, ANALYSIS from an operational model's past runs, REANALYSIS from ERA5. */
  readonly dataset: 'FORECAST' | 'ANALYSIS' | 'REANALYSIS';
  /** The model asked for, as Open-Meteo names it, such as `ecmwf_ifs`. */
  readonly model: string;
  /** Nominal grid spacing, where the model has one fixed spacing. */
  readonly resolutionKm?: number;
  /** The centre of the model cell the values come from, as the provider reports it. */
  readonly cell: Point;
  /** Hours with no value in the period the rules read. Short gaps are filled from their neighbours, never counted as dry. */
  readonly gapHours: number;
}

export interface Provenance {
  readonly rulesVersion: string;
  readonly rain: RainSource;
  /** The elevation model the terrain factors rest on. */
  readonly elevation: string;
}

/** One step of the rules: what was looked at and what it decided. */
export interface Decision {
  readonly step: 'RAIN_CLASS' | 'BURST' | 'FACTOR' | 'SUSCEPTIBILITY' | 'TIDE_LOCK' | 'WINDOW' | 'RESERVOIR_FLOOR' | 'REPORT_FLOOR' | 'LEVEL';
  readonly outcome: string;
  readonly inputs: Readonly<Record<string, string | number | boolean>>;
}

/** Inputs an assessment can do without. Each is named when its source failed. */
export type OptionalInput = 'ENSEMBLE' | 'SEA_LEVEL' | 'CATCHMENT' | 'RESERVOIR' | 'WATER';

/**
 * How complete the data behind an answer was. A stale forecast is the last one fetched for
 * the place, used because the weather source could not be reached; the answer says so
 * instead of failing when people need it most.
 */
export interface DataQuality {
  readonly forecast: 'LIVE' | 'STALE';
  /** When the forecast in use was fetched, for a stale one. */
  readonly forecastFetchedAt?: string;
  readonly missing: readonly OptionalInput[];
  /** Hours of rain the source left empty in the period read, filled from their neighbours. */
  readonly rainGapHours?: number;
}

/** A forecast kept so a later request can fall back on it when the source is down. */
export interface StoredForecast {
  readonly series: readonly HourlyRain[];
  readonly fetchedAt: string;
}

export type RainVerdict = 'MATCHED' | 'UNDER_FORECAST' | 'OVER_FORECAST';

/** One day of a place's record: what was forecast a day ahead against what fell. */
export interface ForecastCheck {
  readonly date: string;
  readonly forecastMm: number;
  readonly observedMm: number;
  readonly forecastClass: RainClass;
  readonly observedClass: RainClass;
  readonly verdict: RainVerdict;
}

export type WaterDepth = 'NONE' | 'ANKLE' | 'KNEE' | 'WAIST';

/**
 * What a model made of the photo sent with a report. Only this verdict is kept; the photo
 * is read once and discarded.
 */
export interface PhotoCheck {
  readonly verdict: 'SHOWS_WATER' | 'NO_WATER' | 'UNCLEAR';
  /** The model's probability that the photo shows flood water, from 0 to 1. */
  readonly waterProbability: number;
  /** The depth the model thought most likely, which may differ from the one reported. */
  readonly depth: WaterDepth;
}

export interface WaterReport {
  readonly id: string;
  readonly point: Point;
  readonly depth: WaterDepth;
  readonly at: string;
  readonly photo?: PhotoCheck;
}

/** One locality in a city-wide snapshot. */
export interface PlaceSummary {
  readonly name: string;
  /** A Chennai locality, or one of the major cities shown on the national map. */
  readonly kind: 'LOCALITY' | 'CITY';
  readonly point: Point;
  readonly level: Level;
  /** The most rain in any 24 hours of the period assessed. */
  readonly worst24hMm: number;
  readonly factors: readonly string[];
  /** The level in each six hour window, in order, so the map can be played through time. */
  readonly timeline: readonly Level[];
  /** Chance of HIGH or worse across the ensemble: in the next 12 hours, and in all 48. */
  readonly chanceHigh12h?: number;
  readonly chanceHigh48h?: number;
}

/** Every listed locality assessed at one moment, or for one past date. */
export interface Snapshot {
  readonly cityId?: string;
  readonly cityRevision?: string;
  readonly rulesVersion?: string;
  readonly basis: 'FORECAST' | 'REPLAY';
  /** Local time the assessments start from. */
  readonly from: string;
  readonly generatedAt: string;
  /** When each six hour window starts, shared by every place's timeline. */
  readonly windowStarts: readonly string[];
  readonly places: readonly PlaceSummary[];
  /** Localities left out because the weather or terrain source failed twice for them. */
  readonly missing: readonly string[];
}

/** A street somebody asked to be told about. It holds a place and nothing about the person. */
export interface Watch {
  readonly key: string;
  readonly point: Point;
  readonly name: string;
  /** The level at the last check, so an alert goes out when risk appears and not while it lasts. */
  readonly lastLevel?: Level;
}

/**
 * Where a vulnerable-person check-in stands. IDLE until the street reaches HIGH; PROMPTED
 * once the volunteer is asked; SAFE when they confirm; ESCALATED when nobody answered in
 * time and the backup contact was told. It returns to IDLE when the risk passes.
 */
export type CheckInState = 'IDLE' | 'PROMPTED' | 'SAFE' | 'ESCALATED';

/**
 * The street of an elderly, sick or disabled person whom a volunteer has agreed to check
 * on. It holds a place and nothing about the person; the contacts' addresses stay with the
 * notification service.
 */
export interface CheckIn {
  readonly id: string;
  readonly point: Point;
  /** A capability, not a secret about anyone: whoever holds it can mark the person safe or remove the check-in. */
  readonly token: string;
  readonly state: CheckInState;
  /** When the state last changed. */
  readonly since: string;
  readonly hasBackup: boolean;
  readonly createdAt: string;
}

/**
 * Every report of water at one street, kept after the report itself expires, so repeated
 * flooding builds a history for places no flood map covers.
 */
export interface FloodMemory {
  readonly key: string;
  readonly point: Point;
  /** Distinct dates water was reported, newest last. */
  readonly days: readonly string[];
  readonly reports: number;
  readonly deepest: WaterDepth;
}

/** One cell of the precomputed city grid: the level and its timeline, without the evidence. */
export interface GridCell {
  readonly lat: number;
  readonly lon: number;
  readonly level: Level;
  readonly timeline: readonly Level[];
  readonly factors: readonly FactorId[];
}

/**
 * Every cell of a regular grid over a city, assessed together once an hour and served as
 * one cacheable file. Rain is fetched once per weather-model cell, not once per grid cell:
 * the model cannot tell streets a kilometre apart, the terrain can.
 */
export interface Grid {
  readonly cityId?: string;
  readonly cityRevision?: string;
  readonly rulesVersion?: string;
  readonly from: string;
  readonly generatedAt: string;
  readonly stepDegrees: number;
  readonly windowStarts: readonly string[];
  readonly cells: readonly GridCell[];
  /** Cells left for a later run because their terrain has not been fetched yet. */
  readonly pending: number;
  /** Cells that failed, most often because the weather for their area could not be read. */
  readonly failed: number;
  /** True when any cell used a kept forecast because the weather source was down. */
  readonly stale: boolean;
}

/**
 * A LoRa mesh gateway as it last reported itself: a Meshtastic node attached to a computer
 * with internet, usually a Raspberry Pi on a rooftop or in a ward office.
 */
export interface GatewayStatus {
  readonly id: string;
  readonly name: string;
  readonly point?: Point;
  readonly firstSeen: string;
  readonly lastSeen: string;
  /** Requests heard on the radio and not yet delivered to the API, held on the gateway's disk. */
  readonly queued: number;
  /** Mesh nodes the gateway's radio has heard recently: a rough measure of mesh coverage. */
  readonly nodesHeard: number;
  readonly radioConnected: boolean;
  readonly batteryPercent?: number;
  readonly version?: string;
}

/** The gateways as the ward console lists them. */
export interface GatewayList {
  readonly gateways: readonly (GatewayStatus & { readonly online: boolean; readonly secondsSinceSeen: number })[];
}

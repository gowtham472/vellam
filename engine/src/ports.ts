import type { Repository } from './api/repository.ts';
import type { CityPack } from './data/cities.ts';
import type { ReservoirReport } from './core/reservoirs.ts';
import type { Assessment, Catchment, HourlyRain, Point, RainSource, SeaLevel, Terrain } from './core/types.ts';
import type { CheckedHour } from './core/verify.ts';
import type { WaterMap } from './core/water.ts';
import type { Photo, PhotoJudgement } from './sources/clef.ts';
import type { Ensemble } from './sources/open-meteo.ts';

/**
 * The ports: everything the engine reaches outside itself. The pipelines and features
 * depend on this interface only, so production (`api/dependencies.ts`), the local server
 * (`scripts/local-api.ts`) and the tests each plug in their own adapters.
 *
 * Required ports are the ones an assessment cannot exist without. Optional ones may be
 * absent from a deployment, and when present may fail: the pipelines then leave that part
 * out and say so in the answer's data quality.
 */

export type { Repository };

export interface RainSeries {
  readonly series: HourlyRain[];
  readonly nowIndex: number;
  /** Where the rain came from; absent only from test fixtures. */
  readonly source?: RainSource;
}

/** One line of the decision log: an assessment as it was made, for audit and later evaluation. */
export interface DecisionRecord {
  readonly at: string;
  readonly point: Point;
  readonly basis: Assessment['basis'];
  readonly from: string;
  readonly level: Assessment['level'];
  readonly provenance?: Assessment['provenance'];
  readonly quality?: Assessment['quality'];
  readonly decisions: NonNullable<Assessment['decisions']>;
}

export interface ServiceDependencies {
  readonly cities?: readonly CityPack[];
  readonly repository: Repository;
  fetchForecast(point: Point, now: Date): Promise<RainSeries>;
  fetchReplay(point: Point, date: string): Promise<RainSeries>;
  fetchTerrain(point: Point): Promise<Terrain>;
  /** The land that drains towards a place. Absent where no terrain tiles are configured. */
  fetchCatchment?(point: Point): Promise<Catchment>;
  /** Every member of a weather ensemble for the days ahead. Absent where none is configured. */
  fetchEnsemble?(point: Point): Promise<Ensemble>;
  /** Forecast sea level near a place, or undefined well inland. Absent where none is configured. */
  fetchSeaLevel?(point: Point): Promise<SeaLevel | undefined>;
  /** Water within a kilometre of a place outside Chennai. Absent where no such map is configured. */
  fetchNearbyWater?(point: Point): Promise<WaterMap>;
  fetchForecastHistory(point: Point, days: number): Promise<CheckedHour[]>;
  /** Today's reservoir bulletin, or the one for a past date. */
  fetchReservoirs(date?: string): Promise<ReservoirReport>;
  /** Asks a model what a report's photo shows. Absent where no model is configured. */
  judgePhoto?(photo: Photo): Promise<PhotoJudgement>;
  /**
   * Sends a message to the subscribers of one topic: `CITY` for everyone, or a street's
   * key for the people watching that street. Absent where alerts are not configured.
   */
  publishAlert?(topic: string, subject: string, message: string): Promise<void>;
  /**
   * Subscribes an email address to city alerts and, when given, to one street. The address
   * must confirm by email. Returns false when the address is already subscribed.
   */
  subscribeToAlerts?(email: string, streetKey?: string): Promise<boolean>;
  /**
   * Subscribes an address to exactly the given topics, for a check-in's volunteer or backup
   * contact. Returns false when the address is already subscribed with other topics.
   */
  subscribeToTopics?(email: string, topics: readonly string[]): Promise<boolean>;
  /** The access key ward staff enter to open the console. Absent where the console is not set up. */
  wardKey?(): Promise<string | undefined>;
  /** The key an SMS gateway sends with each inbound message. Absent where no gateway is set up. */
  smsGatewayKey?(): Promise<string | undefined>;
  /** The key LoRa mesh gateways send with each relay and heartbeat. Absent where no mesh is set up. */
  meshGatewayKey?(): Promise<string | undefined>;
  /** Address of the dashboard, used in links sent by email. */
  readonly publicUrl?: string;
  /** Writes one line per assessment to the decision log. Absent where no log is kept. */
  logDecision?(record: DecisionRecord): void;
  /** Waits between weather requests when many places are assessed in a row. */
  pause?(): Promise<void>;
  now(): Date;
  newId(): string;
}

import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { ReservoirReport } from '../core/reservoirs.ts';
import type { SosRecord } from '../core/triage.ts';
import type {
  Assessment,
  Catchment,
  CheckIn,
  FloodMemory,
  GatewayStatus,
  Grid,
  NearestWater,
  Point,
  Snapshot,
  StoredForecast,
  Terrain,
  Watch,
  WaterDepth,
  WaterReport,
} from '../core/types.ts';

/** How long a resident's report stays on the map. Floodwater in a street is news for hours, not days. */
export const REPORT_LIFETIME_HOURS = 48;

const REPORT_CELL_DEGREES = 0.02;
/** A kept forecast is useful as a fallback for half a day; the item lives a little longer. */
const FORECAST_LIFETIME_HOURS = 18;
/** An SOS is kept a week after its last change, for follow-up and review, then removed. */
export const SOS_LIFETIME_HOURS = 24 * 7;

export interface Repository {
  /** Ground heights never change, so they are kept for good and fetched once per place. */
  getTerrain(point: Point): Promise<Terrain | undefined>;
  saveTerrain(point: Point, terrain: Terrain): Promise<void>;
  /** The nearest water found for a place outside Chennai: null when none is within reach, undefined when never looked up. */
  getNearbyWater(point: Point): Promise<NearestWater | null | undefined>;
  saveNearbyWater(point: Point, water: NearestWater | null): Promise<void>;
  /** A live assessment is reused until the next hourly forecast. */
  getAssessment(point: Point, hour: string): Promise<Assessment | undefined>;
  saveAssessment(point: Point, hour: string, assessment: Assessment, now: Date): Promise<void>;
  saveReport(report: WaterReport, now: Date): Promise<void>;
  /**
   * Reports from the cell containing the point and the cells around it: `rings` cells out
   * in each direction, one by default, about six kilometres across in all.
   */
  reportsNear(point: Point, now: Date, rings?: number): Promise<WaterReport[]>;
  /** Like terrain, a catchment never changes and is traced once per place. */
  getCatchment(point: Point): Promise<Catchment | undefined>;
  saveCatchment(point: Point, catchment: Catchment): Promise<void>;
  /** Adds a report of water to its street's lasting record. */
  recordFlooding(report: WaterReport): Promise<void>;
  listFloodMemory(limit: number): Promise<FloodMemory[]>;
  saveCheckIn(checkIn: CheckIn): Promise<void>;
  getCheckIn(id: string): Promise<CheckIn | undefined>;
  listCheckIns(limit: number): Promise<CheckIn[]>;
  deleteCheckIn(id: string): Promise<void>;
  /** `key` is `LIVE` for the current forecast or a date for a replay. */
  getSnapshot(key: string): Promise<Snapshot | undefined>;
  saveSnapshot(key: string, snapshot: Snapshot): Promise<void>;
  saveWatch(watch: Watch): Promise<void>;
  listWatches(limit: number): Promise<Watch[]>;
  /** `key` is `LIVE` for today's bulletin or a date for a past one. */
  getReservoirs(key: string): Promise<ReservoirReport | undefined>;
  /** Today's bulletin is kept for `hours`; a past one never changes and is kept for good. */
  saveReservoirs(key: string, report: ReservoirReport, now: Date, hours?: number): Promise<void>;
  /** The last forecast fetched for a place, the fallback when the weather source is down. */
  getForecast(point: Point): Promise<StoredForecast | undefined>;
  saveForecast(point: Point, forecast: StoredForecast): Promise<void>;
  /** `key` is `LIVE` for the current hourly grid. */
  getGrid(key: string): Promise<Grid | undefined>;
  saveGrid(key: string, grid: Grid): Promise<void>;
  saveSos(record: SosRecord): Promise<void>;
  getSos(id: string): Promise<SosRecord | undefined>;
  /** Every stored request, newest first, up to `limit`. */
  listSos(limit: number): Promise<SosRecord[]>;
  saveGateway(status: GatewayStatus): Promise<void>;
  listGateways(): Promise<GatewayStatus[]>;
}

/** Places are keyed to about 110 m, a little coarser than the 90 m elevation grid. */
export function placeKey(point: Point): string {
  return `${point.lat.toFixed(3)},${point.lon.toFixed(3)}`;
}

/** Match the coordinate precision of the source request. Keep report grouping separate. */
function sampleKey(point: Point): string {
  // Keep the exact grid intersections warm across upgrades.
  if (+point.lat.toFixed(3) === point.lat && +point.lon.toFixed(3) === point.lon) return placeKey(point);
  return point.lat.toFixed(5) + ',' + point.lon.toFixed(5);
}

function cellIndex(degrees: number): number {
  return Math.floor(degrees / REPORT_CELL_DEGREES);
}

function reportCell(lat: number, lon: number): string {
  return `${String(cellIndex(lat))}:${String(cellIndex(lon))}`;
}

/**
 * The cell a point falls in and its eight neighbours, about six kilometres across in all.
 *
 * Neighbours are found by stepping the whole-number index. Stepping the coordinate by a
 * cell's width and rounding again can land in the same cell twice, because 13.06 / 0.02
 * and 13.08 / 0.02 do not divide exactly; that read one report as two.
 */
export function reportCellsAround(point: Point, rings = 1): string[] {
  const cells: string[] = [];
  for (let dLat = -rings; dLat <= rings; dLat += 1) {
    for (let dLon = -rings; dLon <= rings; dLon += 1) {
      cells.push(`${String(cellIndex(point.lat) + dLat)}:${String(cellIndex(point.lon) + dLon)}`);
    }
  }
  return cells;
}

function epochSeconds(date: Date, plusHours: number): number {
  return Math.floor(date.getTime() / 1000) + plusHours * 3600;
}

const DEPTH_ORDER: readonly WaterDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST'];
/** A street's record keeps its last 60 flooded days, more than a decade of bad monsoons. */
const MEMORY_DAYS = 60;

/** A street's record with one more report of water added. */
export function rememberFlooding(previous: FloodMemory | undefined, report: WaterReport): FloodMemory {
  const day = report.at.slice(0, 10);
  const days = previous?.days.includes(day) === true ? previous.days : [...(previous?.days ?? []), day].slice(-MEMORY_DAYS);
  const deepest =
    previous !== undefined && DEPTH_ORDER.indexOf(previous.deepest) >= DEPTH_ORDER.indexOf(report.depth) ? previous.deepest : report.depth;
  return { key: placeKey(report.point), point: previous?.point ?? report.point, days, reports: (previous?.reports ?? 0) + 1, deepest };
}

export class MemoryRepository implements Repository {
  private readonly terrain = new Map<string, Terrain>();
  readonly forecasts = new Map<string, StoredForecast>();
  readonly grids = new Map<string, Grid>();
  readonly sos = new Map<string, SosRecord>();
  readonly gateways = new Map<string, GatewayStatus>();

  saveGateway(status: GatewayStatus): Promise<void> {
    this.gateways.set(status.id, status);
    return Promise.resolve();
  }

  listGateways(): Promise<GatewayStatus[]> {
    return Promise.resolve([...this.gateways.values()]);
  }

  getForecast(point: Point): Promise<StoredForecast | undefined> {
    return Promise.resolve(this.forecasts.get(sampleKey(point)));
  }

  saveForecast(point: Point, forecast: StoredForecast): Promise<void> {
    this.forecasts.set(sampleKey(point), forecast);
    return Promise.resolve();
  }

  getGrid(key: string): Promise<Grid | undefined> {
    return Promise.resolve(this.grids.get(key));
  }

  saveGrid(key: string, grid: Grid): Promise<void> {
    this.grids.set(key, grid);
    return Promise.resolve();
  }

  saveSos(record: SosRecord): Promise<void> {
    this.sos.set(record.id, record);
    return Promise.resolve();
  }

  getSos(id: string): Promise<SosRecord | undefined> {
    return Promise.resolve(this.sos.get(id));
  }

  listSos(limit: number): Promise<SosRecord[]> {
    return Promise.resolve([...this.sos.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit));
  }

  private readonly catchments = new Map<string, Catchment>();
  readonly memory = new Map<string, FloodMemory>();
  readonly checkIns = new Map<string, CheckIn>();

  getCatchment(point: Point): Promise<Catchment | undefined> {
    return Promise.resolve(this.catchments.get(sampleKey(point)));
  }

  saveCatchment(point: Point, catchment: Catchment): Promise<void> {
    this.catchments.set(sampleKey(point), catchment);
    return Promise.resolve();
  }

  recordFlooding(report: WaterReport): Promise<void> {
    const key = placeKey(report.point);
    this.memory.set(key, rememberFlooding(this.memory.get(key), report));
    return Promise.resolve();
  }

  listFloodMemory(limit: number): Promise<FloodMemory[]> {
    return Promise.resolve([...this.memory.values()].slice(0, limit));
  }

  saveCheckIn(checkIn: CheckIn): Promise<void> {
    this.checkIns.set(checkIn.id, checkIn);
    return Promise.resolve();
  }

  getCheckIn(id: string): Promise<CheckIn | undefined> {
    return Promise.resolve(this.checkIns.get(id));
  }

  listCheckIns(limit: number): Promise<CheckIn[]> {
    return Promise.resolve([...this.checkIns.values()].slice(0, limit));
  }

  deleteCheckIn(id: string): Promise<void> {
    this.checkIns.delete(id);
    return Promise.resolve();
  }
  private readonly water = new Map<string, NearestWater | null>();
  private readonly assessments = new Map<string, Assessment>();
  readonly reports: WaterReport[] = [];
  readonly snapshots = new Map<string, Snapshot>();
  readonly reservoirs = new Map<string, ReservoirReport>();
  readonly watches = new Map<string, Watch>();

  saveWatch(watch: Watch): Promise<void> {
    this.watches.set(watch.key, watch);
    return Promise.resolve();
  }

  listWatches(limit: number): Promise<Watch[]> {
    return Promise.resolve([...this.watches.values()].slice(0, limit));
  }

  getReservoirs(key: string): Promise<ReservoirReport | undefined> {
    return Promise.resolve(this.reservoirs.get(key));
  }

  saveReservoirs(key: string, report: ReservoirReport): Promise<void> {
    this.reservoirs.set(key, report);
    return Promise.resolve();
  }

  getSnapshot(key: string): Promise<Snapshot | undefined> {
    return Promise.resolve(this.snapshots.get(key));
  }

  saveSnapshot(key: string, snapshot: Snapshot): Promise<void> {
    this.snapshots.set(key, snapshot);
    return Promise.resolve();
  }

  getNearbyWater(point: Point): Promise<NearestWater | null | undefined> {
    return Promise.resolve(this.water.get(sampleKey(point)));
  }

  saveNearbyWater(point: Point, water: NearestWater | null): Promise<void> {
    this.water.set(sampleKey(point), water);
    return Promise.resolve();
  }

  getTerrain(point: Point): Promise<Terrain | undefined> {
    return Promise.resolve(this.terrain.get(sampleKey(point)));
  }

  saveTerrain(point: Point, terrain: Terrain): Promise<void> {
    this.terrain.set(sampleKey(point), terrain);
    return Promise.resolve();
  }

  getAssessment(point: Point, hour: string): Promise<Assessment | undefined> {
    return Promise.resolve(this.assessments.get(`${sampleKey(point)}@${hour}`));
  }

  saveAssessment(point: Point, hour: string, assessment: Assessment): Promise<void> {
    this.assessments.set(`${sampleKey(point)}@${hour}`, assessment);
    return Promise.resolve();
  }

  saveReport(report: WaterReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }

  reportsNear(point: Point, now: Date, rings = 1): Promise<WaterReport[]> {
    const cells = new Set(reportCellsAround(point, rings));
    const oldest = new Date(now.getTime() - REPORT_LIFETIME_HOURS * 3_600_000).toISOString();
    return Promise.resolve(
      this.reports.filter((report) => cells.has(reportCell(report.point.lat, report.point.lon)) && report.at >= oldest),
    );
  }
}

export class DynamoRepository implements Repository {
  private readonly client: DynamoDBDocumentClient;
  private readonly table: string;

  constructor(client: DynamoDBDocumentClient, table: string) {
    this.client = client;
    this.table = table;
  }

  async getNearbyWater(point: Point): Promise<NearestWater | null | undefined> {
    const item = await this.get('WATER', sampleKey(point));
    return item === undefined ? undefined : ((item['water'] as NearestWater | undefined) ?? null);
  }

  async saveNearbyWater(point: Point, water: NearestWater | null): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'WATER', sk: sampleKey(point), ...(water === null ? {} : { water }) } }));
  }

  async getTerrain(point: Point): Promise<Terrain | undefined> {
    const item = await this.get('TERRAIN', sampleKey(point));
    return item?.['terrain'] as Terrain | undefined;
  }

  async saveTerrain(point: Point, terrain: Terrain): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'TERRAIN', sk: sampleKey(point), terrain } }));
  }

  async getAssessment(point: Point, hour: string): Promise<Assessment | undefined> {
    const item = await this.get(`ASSESSMENT#${hour}`, sampleKey(point));
    return item?.['assessment'] as Assessment | undefined;
  }

  async saveAssessment(point: Point, hour: string, assessment: Assessment, now: Date): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table,
        Item: { pk: `ASSESSMENT#${hour}`, sk: sampleKey(point), assessment, expiresAt: epochSeconds(now, 2) },
      }),
    );
  }

  async saveReport(report: WaterReport, now: Date): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          pk: `REPORT#${reportCell(report.point.lat, report.point.lon)}`,
          sk: `${report.at}#${report.id}`,
          report,
          expiresAt: epochSeconds(now, REPORT_LIFETIME_HOURS),
        },
      }),
    );
  }

  async reportsNear(point: Point, now: Date, rings = 1): Promise<WaterReport[]> {
    // DynamoDB removes expired items within days, not at the moment they expire, so the
    // query also bounds the sort key by time.
    const oldest = new Date(now.getTime() - REPORT_LIFETIME_HOURS * 3_600_000).toISOString();
    const pages = await Promise.all(
      reportCellsAround(point, rings).map((cell) =>
        this.client.send(
          new QueryCommand({
            TableName: this.table,
            KeyConditionExpression: 'pk = :pk AND sk >= :oldest',
            ExpressionAttributeValues: { ':pk': `REPORT#${cell}`, ':oldest': oldest },
            Limit: 200,
          }),
        ),
      ),
    );
    return pages.flatMap((page) => (page.Items ?? []).map((item) => item['report'] as WaterReport));
  }

  async getSnapshot(key: string): Promise<Snapshot | undefined> {
    const item = await this.get('SNAPSHOT', key);
    return item?.['snapshot'] as Snapshot | undefined;
  }

  async saveSnapshot(key: string, snapshot: Snapshot): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'SNAPSHOT', sk: key, snapshot } }));
  }

  async saveWatch(watch: Watch): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'WATCH', sk: watch.key, watch } }));
  }

  async listWatches(limit: number): Promise<Watch[]> {
    const page = await this.client.send(
      new QueryCommand({ TableName: this.table, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': 'WATCH' }, Limit: limit }),
    );
    return (page.Items ?? []).map((item) => item['watch'] as Watch);
  }

  async getReservoirs(key: string): Promise<ReservoirReport | undefined> {
    const item = await this.get('RESERVOIRS', key);
    // An expired item can outlive its time by days before DynamoDB removes it.
    const expiresAt = item?.['expiresAt'];
    if (typeof expiresAt === 'number' && expiresAt < Date.now() / 1000) return undefined;
    return item?.['report'] as ReservoirReport | undefined;
  }

  async saveReservoirs(key: string, report: ReservoirReport, now: Date, hours?: number): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table,
        Item: { pk: 'RESERVOIRS', sk: key, report, ...(hours === undefined ? {} : { expiresAt: epochSeconds(now, hours) }) },
      }),
    );
  }

  async getCatchment(point: Point): Promise<Catchment | undefined> {
    const item = await this.get('CATCHMENT', sampleKey(point));
    return item?.['catchment'] as Catchment | undefined;
  }

  async saveCatchment(point: Point, catchment: Catchment): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'CATCHMENT', sk: sampleKey(point), catchment } }));
  }

  /**
   * Read, add and write back. Two reports for one street in the same instant could lose one
   * count, which a record of how often a street floods can bear.
   */
  async recordFlooding(report: WaterReport): Promise<void> {
    const key = placeKey(report.point);
    const item = await this.get('MEMORY', key);
    const memory = rememberFlooding(item?.['memory'] as FloodMemory | undefined, report);
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'MEMORY', sk: key, memory } }));
  }

  async listFloodMemory(limit: number): Promise<FloodMemory[]> {
    return (await this.query('MEMORY', limit)).map((item) => item['memory'] as FloodMemory);
  }

  async saveCheckIn(checkIn: CheckIn): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'CHECKIN', sk: checkIn.id, checkIn } }));
  }

  async getCheckIn(id: string): Promise<CheckIn | undefined> {
    return (await this.get('CHECKIN', id))?.['checkIn'] as CheckIn | undefined;
  }

  async listCheckIns(limit: number): Promise<CheckIn[]> {
    return (await this.query('CHECKIN', limit)).map((item) => item['checkIn'] as CheckIn);
  }

  async deleteCheckIn(id: string): Promise<void> {
    await this.client.send(new DeleteCommand({ TableName: this.table, Key: { pk: 'CHECKIN', sk: id } }));
  }

  async getForecast(point: Point): Promise<StoredForecast | undefined> {
    return (await this.get('FORECAST', sampleKey(point)))?.['forecast'] as StoredForecast | undefined;
  }

  async saveForecast(point: Point, forecast: StoredForecast): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table,
        Item: { pk: 'FORECAST', sk: sampleKey(point), forecast, expiresAt: epochSeconds(new Date(forecast.fetchedAt), FORECAST_LIFETIME_HOURS) },
      }),
    );
  }

  async getGrid(key: string): Promise<Grid | undefined> {
    return (await this.get('GRID', key))?.['grid'] as Grid | undefined;
  }

  /** A grid of the city is about 150 KB, inside DynamoDB's 400 KB item limit up to roughly 2,500 cells. */
  async saveGrid(key: string, grid: Grid): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { pk: 'GRID', sk: key, grid } }));
  }

  /**
   * Requests share one partition: a city in a flood produces hundreds or a few thousand,
   * well inside what one partition serves. Dispatch at state scale, with assignment and
   * routing, belongs in PostGIS (docs/production-architecture.md, "SOS and dispatch").
   */
  async saveSos(record: SosRecord): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table,
        Item: { pk: 'SOS', sk: record.id, record, createdAt: record.createdAt, expiresAt: epochSeconds(new Date(record.updatedAt), SOS_LIFETIME_HOURS) },
      }),
    );
  }

  async getSos(id: string): Promise<SosRecord | undefined> {
    return (await this.get('SOS', id))?.['record'] as SosRecord | undefined;
  }

  async listSos(limit: number): Promise<SosRecord[]> {
    const records: SosRecord[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const page = await this.client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': 'SOS' },
          ...(start === undefined ? {} : { ExclusiveStartKey: start }),
        }),
      );
      records.push(...(page.Items ?? []).map((item) => item['record'] as SosRecord));
      start = page.LastEvaluatedKey;
    } while (start !== undefined && records.length < limit);
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  /** Gateways are few, one per rooftop or ward office; a gateway silent for 30 days drops out. */
  async saveGateway(status: GatewayStatus): Promise<void> {
    await this.client.send(
      new PutCommand({ TableName: this.table, Item: { pk: 'GATEWAY', sk: status.id, status, expiresAt: epochSeconds(new Date(status.lastSeen), 24 * 30) } }),
    );
  }

  async listGateways(): Promise<GatewayStatus[]> {
    return (await this.query('GATEWAY', 500)).map((item) => item['status'] as GatewayStatus);
  }

  private async query(pk: string, limit: number): Promise<Record<string, unknown>[]> {
    const page = await this.client.send(
      new QueryCommand({ TableName: this.table, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': pk }, Limit: limit }),
    );
    return page.Items ?? [];
  }

  private async get(pk: string, sk: string): Promise<Record<string, unknown> | undefined> {
    const result = await this.client.send(new GetCommand({ TableName: this.table, Key: { pk, sk } }));
    return result.Item;
  }
}

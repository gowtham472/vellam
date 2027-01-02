import { distanceMetres } from '../core/geo.ts';
import type { CheckInState, FloodMemory, Level, Point, WaterDepth, WaterReport } from '../core/types.ts';
import { readPoint } from '../api/http.ts';
import { cityAt, floodedStreetNear } from '../data/reference.ts';
import type { ServiceDependencies } from '../ports.ts';
import { citySnapshot } from '../pipeline/snapshot.ts';

/**
 * The ward officer console: what ward and municipal staff need to send pumps, teams and
 * volunteers to the right streets. It lists residents' reports grouped by street, the
 * places most likely to flood in the next 12 hours, check-ins waiting on someone, and a
 * desilting list that ranks streets by how often and how badly they have flooded.
 *
 * Check-ins carry the street of a vulnerable person, so the console asks for an access key
 * (see `ward-key.ts`).
 */

const DEFAULT_RADIUS_METRES = 4000;
const MAX_RADIUS_METRES = 6000;
/** Reports this close together are taken to be about the same street. */
export const CLUSTER_METRES = 150;
/** Places on the city map and streets in the flood record are ranked across a whole city. */
const CITY_METRES = 30_000;
const REPORT_CELL_METRES = 2200;
const DEPTHS: readonly WaterDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST'];
const LEVELS: readonly Level[] = ['LOW', 'WATCH', 'HIGH', 'SEVERE'];

export interface ReportCluster {
  readonly point: Point;
  readonly reports: number;
  readonly deepest: WaterDepth;
  readonly latest: string;
  /** Reports whose photo a model judged to show water. */
  readonly photosShowingWater: number;
}

/** Groups reports into streets: each joins the first group whose centre is within 150 m. */
export function clusterReports(reports: readonly WaterReport[]): ReportCluster[] {
  const groups: { point: Point; members: WaterReport[] }[] = [];
  for (const report of [...reports].sort((a, b) => b.at.localeCompare(a.at))) {
    const group = groups.find((candidate) => distanceMetres(candidate.point, report.point) <= CLUSTER_METRES);
    if (group === undefined) groups.push({ point: report.point, members: [report] });
    else group.members.push(report);
  }
  return groups
    .map(({ point, members }) => ({
      point,
      reports: members.length,
      deepest: members.reduce<WaterDepth>((deep, r) => (DEPTHS.indexOf(r.depth) > DEPTHS.indexOf(deep) ? r.depth : deep), 'NONE'),
      latest: members[0]?.at ?? '',
      photosShowingWater: members.filter((r) => r.photo?.verdict === 'SHOWS_WATER').length,
    }))
    .sort((a, b) => DEPTHS.indexOf(b.deepest) - DEPTHS.indexOf(a.deepest) || b.reports - a.reports);
}

export interface PriorityStreet {
  readonly name: string;
  readonly point: Point;
  readonly score: number;
  readonly reasons: readonly string[];
}

/** Lasting features of a place, by the title the rules give them, and what each adds to the desilting score. */
const LASTING: Readonly<Record<string, number>> = {
  'This street flooded in 2015': 3,
  'Streets nearby flooded in 2015': 2,
  'This street flooded in local records': 3,
  'Streets nearby flooded in local records': 2,
  'Collects water from upstream': 2,
  'Lower than its surroundings': 1,
  'Low ground': 1,
  'Close to a water body': 1,
};

/**
 * How a street in the flood record scores: three for each day it flooded, one for each
 * report up to ten, more for deep water and for flooding in 2015. Repeat flooding counts
 * most, because a drain that chokes every storm is the one to clear first.
 */
export function memoryPriority(memory: FloodMemory, floodedStreetMetres: number | undefined): PriorityStreet {
  const reasons = [`Water reported on ${String(memory.days.length)} day${memory.days.length === 1 ? '' : 's'} (${String(memory.reports)} report${memory.reports === 1 ? '' : 's'})`];
  let score = 3 * memory.days.length + Math.min(memory.reports, 10);
  if (memory.deepest === 'KNEE' || memory.deepest === 'WAIST') {
    score += memory.deepest === 'WAIST' ? 2 : 1;
    reasons.push(`Up to ${memory.deepest === 'WAIST' ? 'waist' : 'knee'} deep`);
  }
  if (floodedStreetMetres !== undefined && floodedStreetMetres <= 200) {
    score += 2;
    reasons.push('Past flooding nearby');
  }
  return { name: `Street at ${memory.point.lat.toFixed(4)}, ${memory.point.lon.toFixed(4)}`, point: memory.point, score, reasons };
}

export interface WardView {
  readonly centre: Point;
  readonly radiusMetres: number;
  readonly generatedAt: string;
  readonly clusters: readonly ReportCluster[];
  /** Places on the live city map, most likely to reach HIGH in the next 12 hours first. */
  readonly atRisk: readonly {
    readonly name: string;
    readonly point: Point;
    readonly level: Level;
    readonly chanceHigh12h?: number;
    readonly worst24hMm: number;
    readonly distanceMetres: number;
  }[];
  readonly checkIns: readonly { readonly id: string; readonly point: Point; readonly state: CheckInState; readonly since: string }[];
  /** Check-ins in the area that are waiting for a storm. */
  readonly checkInsIdle: number;
  readonly desilting: readonly PriorityStreet[];
  readonly snapshotFrom?: string;
}

/** Everything the console shows. The caller has already checked the ward key. */
export async function wardView(deps: ServiceDependencies, query: Record<string, string | undefined>): Promise<WardView> {
  const centre = readPoint(query);
  const asked = Number(query['radius'] ?? DEFAULT_RADIUS_METRES);
  const radiusMetres = Number.isFinite(asked) ? Math.min(MAX_RADIUS_METRES, Math.max(500, Math.round(asked))) : DEFAULT_RADIUS_METRES;
  const now = deps.now();

  const [reports, checkIns, memory, snapshot] = await Promise.all([
    deps.repository.reportsNear(centre, now, Math.ceil(radiusMetres / REPORT_CELL_METRES)),
    deps.repository.listCheckIns(500),
    deps.repository.listFloodMemory(1000),
    citySnapshot(deps, undefined, cityAt(centre, deps.cities)?.id).catch(() => undefined),
  ]);

  const inZone = (point: Point) => distanceMetres(centre, point) <= radiusMetres;
  const inCity = (point: Point) => distanceMetres(centre, point) <= CITY_METRES;

  const atRisk = (snapshot?.places ?? [])
    .filter((place) => inCity(place.point))
    .map((place) => ({
      name: place.name,
      point: place.point,
      level: place.level,
      ...(place.chanceHigh12h === undefined ? {} : { chanceHigh12h: place.chanceHigh12h }),
      worst24hMm: place.worst24hMm,
      distanceMetres: Math.round(distanceMetres(centre, place.point)),
    }))
    .filter((place) => place.level !== 'LOW' || (place.chanceHigh12h ?? 0) > 0)
    .sort((a, b) => (b.chanceHigh12h ?? 0) - (a.chanceHigh12h ?? 0) || LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))
    .slice(0, 20);

  const zoneCheckIns = checkIns.filter((checkIn) => inZone(checkIn.point));
  const waiting = zoneCheckIns
    .filter((checkIn) => checkIn.state !== 'IDLE')
    .sort((a, b) => (a.state === 'ESCALATED' ? -1 : 0) - (b.state === 'ESCALATED' ? -1 : 0) || a.since.localeCompare(b.since))
    .map(({ id, point, state, since }) => ({ id, point, state, since }));

  const fromMemory = memory.filter((street) => inCity(street.point)).map((street) => memoryPriority(street, floodedStreetNear(street.point, deps.cities)));
  const fromMap = (snapshot?.places ?? [])
    .filter((place) => place.kind === 'LOCALITY' && inCity(place.point))
    .map((place) => {
      const reasons = place.factors.filter((title) => LASTING[title] !== undefined);
      return { name: place.name, point: place.point, score: reasons.reduce((sum, title) => sum + (LASTING[title] ?? 0), 0), reasons };
    })
    .filter((place) => place.score > 0);
  const desilting = [...fromMemory, ...fromMap].sort((a, b) => b.score - a.score).slice(0, 15);

  return {
    centre,
    radiusMetres,
    generatedAt: now.toISOString(),
    clusters: clusterReports(reports.filter((report) => inZone(report.point) && report.depth !== 'NONE')),
    atRisk,
    checkIns: waiting,
    checkInsIdle: zoneCheckIns.length - waiting.length,
    desilting,
    ...(snapshot === undefined ? {} : { snapshotFrom: snapshot.from }),
  };
}

/** What a resident sees for one place: the assessment with neighbours' reports applied, guidance and helplines. */
import { distanceMetres } from '../core/geo.ts';
import { GUIDANCE_SOURCE, guidanceFor, HELPLINE_SOURCE, HELPLINES, type Guidance, type Helpline } from '../core/guidance.ts';
import { applyReports, type NearbyReport } from '../core/reports.ts';
import type { Assessment, ForecastCheck, Point, WaterReport } from '../core/types.ts';
import { dailyChecks, summarize, type TrackRecord } from '../core/verify.ts';
import type { ServiceDependencies } from '../ports.ts';
import { assessPlace } from '../pipeline/assess-place.ts';
import { reportsAround } from './reports.ts';

const TRACK_RECORD_DAYS = 30;

export interface PlaceView {
  readonly assessment: Assessment;
  readonly guidance: Guidance;
  readonly reports: readonly WaterReport[];
  readonly sources: { readonly guidance: string; readonly helplines: string };
  readonly helplines: readonly Helpline[];
}

/** Everything the dashboard shows for one place. */
export async function viewPlace(deps: ServiceDependencies, point: Point, date?: string): Promise<PlaceView> {
  const [base, reports] = await Promise.all([
    assessPlace(deps, point, date),
    date === undefined ? reportsAround(deps, point) : Promise.resolve([]),
  ]);
  // Reports are applied on every view, after the hourly cache, so a report shows in the
  // answer the moment it is sent.
  const now = deps.now().getTime();
  const nearby: NearbyReport[] = reports.map((report) => ({
    depth: report.depth,
    distanceMetres: distanceMetres(point, report.point),
    hoursAgo: (now - Date.parse(report.at)) / 3_600_000,
    ...(report.photo === undefined ? {} : { photo: report.photo }),
  }));
  const assessment = applyReports(base, nearby);
  return {
    assessment,
    guidance: guidanceFor(assessment.level),
    reports,
    sources: { guidance: GUIDANCE_SOURCE, helplines: HELPLINE_SOURCE },
    helplines: HELPLINES.filter((line) => line.reach === 'INDIA' || assessment.cityId === 'chennai'),
  };
}

export interface TrackRecordResult {
  readonly point: Point;
  readonly record: TrackRecord;
  readonly checks: readonly ForecastCheck[];
}

/** How the day-ahead rain forecast for this place compared with what fell, day by day. */
export async function trackRecord(deps: ServiceDependencies, point: Point): Promise<TrackRecordResult> {
  const checks = dailyChecks(await deps.fetchForecastHistory(point, TRACK_RECORD_DAYS));
  return { point, record: summarize(checks), checks };
}

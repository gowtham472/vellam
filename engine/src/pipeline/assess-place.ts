/**
 * The assessment pipeline for one place:
 *
 *   1. context   terrain, water, history, reservoir, catchment, tide   (pipeline/context.ts)
 *   2. rain      forecast with stale fallback, or the record           (pipeline/rain.ts)
 *   3. rules     the deterministic rules in core/assess.ts
 *   4. ensemble  the same rules on every ensemble member, for chances  (optional)
 *   5. quality   what was stale or missing, attached to the answer
 *   6. cache     kept for the hour, but only when nothing was degraded
 *
 * Stages 1, 2 and the ensemble fetch run in parallel. Resident reports are applied after
 * the cache, per view, in features/place.ts, so a report shows the moment it is sent.
 */
import { assess, type AssessmentInput } from '../core/assess.ts';
import { memberSeries, outlookFrom, withOutlook } from '../core/outlook.ts';
import type { Assessment, DataQuality, Point } from '../core/types.ts';
import type { ServiceDependencies } from '../ports.ts';
import { chennaiHour } from '../sources/open-meteo.ts';
import { gatherContext } from './context.ts';
import { MissingInputs, optional } from './optional.ts';
import { liveRain, replayRain } from './rain.ts';

/**
 * Assesses a place from the live forecast, or from the historical record when `date` is
 * given. Live assessments are reused within the hour, because the forecast they rest on
 * does not change more often than that.
 */
export async function assessPlace(deps: ServiceDependencies, point: Point, date?: string, lookUpWater = true): Promise<Assessment> {
  const now = deps.now();
  const hour = chennaiHour(now);
  const live = date === undefined;
  if (live) {
    const cached = await deps.repository.getAssessment(point, hour);
    if (cached !== undefined) return cached;
  }
  const missing = new MissingInputs();
  const [rainInput, context, ensemble] = await Promise.all([
    live ? liveRain(deps, point, now) : replayRain(deps, point, date),
    gatherContext(deps, point, { lookUpWater, missing, ...(live ? {} : { date }) }),
    live && deps.fetchEnsemble !== undefined ? optional('ENSEMBLE', deps.fetchEnsemble.bind(undefined, point), missing) : Promise.resolve(undefined),
  ]);
  const { rain } = rainInput;
  const input: AssessmentInput = {
    point,
    series: rain.series,
    nowIndex: rain.nowIndex,
    basis: live ? 'FORECAST' : 'REPLAY',
    ...context,
  };
  let assessment = assess(input);
  if (ensemble !== undefined) {
    const runs = memberSeries(rain.series, rain.nowIndex, ensemble.members).map((series) => assess({ ...input, series }));
    const outlook = outlookFrom(ensemble.model, runs);
    if (outlook !== undefined) assessment = withOutlook(assessment, outlook);
  }
  const quality: DataQuality | undefined =
    rainInput.staleSince !== undefined || missing.list().length > 0
      ? {
          forecast: rainInput.staleSince === undefined ? 'LIVE' : 'STALE',
          ...(rainInput.staleSince === undefined ? {} : { forecastFetchedAt: rainInput.staleSince }),
          missing: missing.list(),
        }
      : undefined;
  if (quality !== undefined) assessment = { ...assessment, quality };
  // A degraded answer is not kept for the hour, so the next request tries the sources again.
  if (live && quality === undefined) await deps.repository.saveAssessment(point, hour, assessment, now);
  return assessment;
}

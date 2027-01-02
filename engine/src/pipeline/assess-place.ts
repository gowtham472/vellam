/**
 * The assessment pipeline for one place:
 *
 *   1. context   terrain, water, history, reservoir, catchment, tide   (pipeline/context.ts)
 *   2. rain      forecast with stale fallback, or the record           (pipeline/rain.ts)
 *   3. rules     the deterministic rules in core/assess.ts
 *   4. ensemble  the same rules on every ensemble member, for chances  (optional)
 *   5. quality   what was stale or missing, attached to the answer
 *   6. record    the provenance (rain model and cell, elevation model, rules version) on the
 *                answer, and one line in the decision log
 *   7. cache     kept for the hour, but only when nothing was degraded
 *
 * Stages 1, 2 and the ensemble fetch run in parallel. Resident reports are applied after
 * the cache, per view, in features/place.ts, so a report shows the moment it is sent.
 */
import { assess, RULES_VERSION, type AssessmentInput } from '../core/assess.ts';
import { memberSeries, outlookFrom, withOutlook } from '../core/outlook.ts';
import type { Assessment, DataQuality, Point, Provenance } from '../core/types.ts';
import type { ServiceDependencies } from '../ports.ts';
import { chennaiHour } from '../sources/open-meteo.ts';
import { gatherContext } from './context.ts';
import { MissingInputs, optional } from './optional.ts';
import { cityAt } from '../data/reference.ts';
import { adjustReplay } from './imd.ts';
import { liveRain, replayRain } from './rain.ts';

/**
 * The elevation behind every terrain factor. A surface model: in built-up areas it measures
 * rooftops as well as ground, which is why the height thresholds are large (core/assess.ts).
 */
export const ELEVATION_SOURCE = 'Copernicus DEM GLO-90 (90 m surface model) via Open-Meteo';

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
    const city = cityAt(point, deps.cities);
    if (cached?.point.lat === point.lat && cached.point.lon === point.lon &&
        cached.cityId === city?.id && cached.cityRevision === city?.revision &&
        cached.decisions?.at(-1)?.inputs['rulesVersion'] === RULES_VERSION &&
        (lookUpWater === false || city || !deps.fetchNearbyWater || cached.waterSearched)) return cached;
  }
  const missing = new MissingInputs();
  const [rainInput, context, ensemble] = await Promise.all([
    live ? liveRain(deps, point, now) : replayRain(deps, point, date),
    gatherContext(deps, point, { lookUpWater, missing, ...(live ? {} : { date }) }),
    live && deps.fetchEnsemble !== undefined ? optional('ENSEMBLE', deps.fetchEnsemble.bind(undefined, point), missing) : Promise.resolve(undefined),
  ]);
  const rain = !live && context.cityId === 'chennai' ? adjustReplay(rainInput.rain, point) : rainInput.rain;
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
  const gapHours = rain.source?.gapHours ?? 0;
  const quality: DataQuality | undefined =
    rainInput.staleSince !== undefined || missing.list().length > 0 || gapHours > 0
      ? {
          forecast: rainInput.staleSince === undefined ? 'LIVE' : 'STALE',
          ...(rainInput.staleSince === undefined ? {} : { forecastFetchedAt: rainInput.staleSince }),
          missing: missing.list(),
          ...(gapHours > 0 ? { rainGapHours: gapHours } : {}),
        }
      : undefined;
  if (quality !== undefined) assessment = { ...assessment, quality };
  if (rain.source?.imdDays) {
    assessment = { ...assessment, evidence: [...assessment.evidence, {
      source: 'JUDGEMENT',
      statement: `IMD daily rainfall adjusted ${rain.source.imdDays.length} days of ${rain.source.model} rain. The hourly pattern is modelled. Nearby grid cells cannot resolve street rainfall.`,
      link: 'https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html',
    }] };
  } else if (rain.source?.dataset === 'REANALYSIS') {
    assessment = {
      ...assessment,
      evidence: [
        ...assessment.evidence,
        {
          source: 'JUDGEMENT',
          statement: `This replay uses ERA5 (about ${String(rain.source.resolutionKm ?? 31)} km cells). Local rainfall peaks can be much higher than the estimate` +
            (context.cityId === 'chennai' && date === '2015-12-01' ? '. ERA5 shows 51 mm over Chennai where IMD reported 345 mm' : ''),
          ...(context.cityId === 'chennai' && date === '2015-12-01' && { link: 'https://earthobservatory.nasa.gov/images/87131/historic-rainfall-floods-southeast-india' }),
        },
      ],
    };
  }
  if (rain.source !== undefined) {
    const provenance: Provenance = { rulesVersion: RULES_VERSION, rain: rain.source, elevation: ELEVATION_SOURCE };
    assessment = { ...assessment, provenance };
  }
  deps.logDecision?.({
    at: now.toISOString(),
    point,
    basis: assessment.basis,
    from: assessment.from,
    level: assessment.level,
    ...(assessment.provenance === undefined ? {} : { provenance: assessment.provenance }),
    ...(assessment.quality === undefined ? {} : { quality: assessment.quality }),
    decisions: assessment.decisions ?? [],
  });
  // A degraded answer is not kept for the hour, so the next request tries the sources again.
  if (live && quality === undefined) await deps.repository.saveAssessment(point, hour, assessment, now);
  return assessment;
}

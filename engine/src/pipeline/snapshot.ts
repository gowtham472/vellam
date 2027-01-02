/**
 * The scheduled city job: assess every listed locality, store the snapshot the map opens
 * with, alert subscribers when risk first appears, and check watched streets.
 */
import { assessmentReasons, RULES_VERSION } from '../core/assess.ts';
import { guidanceFor } from '../core/guidance.ts';
import { chanceWithin } from '../core/outlook.ts';
import type { Assessment, Level, PlaceSummary, Snapshot } from '../core/types.ts';
import { CHENNAI, cityById, datasetKey, listPlaces, type ListedPlace } from '../data/reference.ts';
import { HttpError } from '../api/http.ts';
import type { ServiceDependencies } from '../ports.ts';
import { assessPlace } from './assess-place.ts';

export const LIVE_SNAPSHOT = 'LIVE';
const CITY_TOPIC = 'CITY';
const MAX_WATCHES = 100;
export const ALERT_LEVELS: readonly Level[] = ['HIGH', 'SEVERE'];

function summarizePlace(place: ListedPlace, assessment: Assessment): PlaceSummary {
  return {
    name: place.name,
    kind: place.kind,
    point: { lat: place.lat, lon: place.lon },
    level: assessment.level,
    worst24hMm: Math.max(0, ...assessment.windows.map((window) => window.trailing24hMm)),
    factors: assessmentReasons(assessment),
    timeline: assessment.windows.map((window) => window.level),
    ...(assessment.outlook === undefined
      ? {}
      : { chanceHigh12h: chanceWithin(assessment.outlook, 12), chanceHigh48h: assessment.outlook.overall.HIGH }),
  };
}

/**
 * Assesses every listed locality and stores the result, so the map opens without the
 * browser asking for sixty places one by one. Run on a schedule for the live forecast and
 * once per past storm for a replay.
 *
 * An alert goes out only when a live snapshot has places at HIGH or above and the one
 * before it had none, so subscribers hear when a threat appears, not every three hours
 * while it lasts.
 */
export async function buildSnapshot(deps: ServiceDependencies, date?: string, cityId?: string, refreshOnly = false): Promise<Snapshot> {
  const city = cityId === undefined ? CHENNAI : cityById(cityId, deps.cities);
  const national = city.id === CHENNAI.id && date === undefined;
  const started = deps.now();
  const fixed = { ...deps, now: () => started };
  const places: PlaceSummary[] = [];
  let from = '';
  let windowStarts: string[] = [];
  // A place that fails is tried once more after all the others, by which time a brief
  // outage at the source has usually passed. One that fails twice is named in `missing`
  // so that a single bad answer does not cost the whole city its map.
  let pending = listPlaces(national ? undefined : city);
  for (let pass = 0; pass < 2 && pending.length > 0; pass += 1) {
    const failed: ListedPlace[] = [];
    for (const place of pending) {
      try {
        const assessment = await assessPlace(fixed, { lat: place.lat, lon: place.lon }, date, false);
        if (assessment.windows.length !== 8 || (from && assessment.from !== from)) throw new Error('Incomplete or misaligned hours');
        if (date && assessment.quality?.missing.length) throw new Error('Incomplete historical sources');
        from = assessment.from;
        windowStarts = assessment.windows.map((window) => window.start);
        places.push(summarizePlace(place, assessment));
      } catch (error) {
        console.warn(`Snapshot: ${place.name} not assessed on pass ${String(pass + 1)}: ${error instanceof Error ? error.message : String(error)}`);
        failed.push(place);
      }
      await deps.pause?.();
    }
    pending = failed;
  }
  if (places.length === 0) throw new Error('No locality could be assessed; the weather source is unavailable');
  if (date && pending.length > 0) throw new Error('Incomplete replay. Retained previous snapshot. Missing ' + pending.map(p => p.name).join(', '));
  places.sort((a, b) => a.name.localeCompare(b.name));
  const snapshot: Snapshot = {
    cityId: city.id, cityRevision: city.revision, rulesVersion: RULES_VERSION,
    basis: date === undefined ? 'FORECAST' : 'REPLAY',
    from,
    generatedAt: deps.now().toISOString(),
    windowStarts,
    places,
    missing: pending.map((place) => place.name),
  };
  const key = datasetKey(city, date ?? LIVE_SNAPSHOT);
  const previous = national ? await deps.repository.getSnapshot(key) : undefined;
  const atRisk = places.filter((place) => ALERT_LEVELS.includes(place.level));
  const wasAtRisk = previous?.places.some((place) => ALERT_LEVELS.includes(place.level)) ?? false;
  // An operator refresh must never consume an alert transition or visit personal watches.
  if (refreshOnly && (pending.length || (national && (atRisk.length > 0) !== wasAtRisk))) {
    throw new Error('Retained previous snapshot. Incomplete coverage or alert state change requires a scheduled run.');
  }
  await deps.repository.saveSnapshot(key, snapshot);

  if (national && !refreshOnly) {
    if (atRisk.length > 0 && !wasAtRisk) {
      await deps.publishAlert?.(
        CITY_TOPIC,
        `Vellam: flooding likely in ${String(atRisk.length)} place${atRisk.length === 1 ? '' : 's'}`,
        [
          'The rain forecast for the next 48 hours puts these places at HIGH or SEVERE risk:',
          '',
          ...atRisk.map((place) => `- ${place.name}: ${place.level}, up to ${String(place.worst24hMm)} mm in 24 hours`),
          '',
          'Open Vellam for your own street, the reasons, and what to do.',
        ].join('\n'),
      );
    }
    await checkWatches(deps);
  }
  return snapshot;
}

/**
 * Assesses each watched street and tells the people watching it when it first reaches HIGH
 * or SEVERE. A street that fails to assess is skipped until the next run.
 */
async function checkWatches(deps: ServiceDependencies): Promise<void> {
  for (const watch of await deps.repository.listWatches(MAX_WATCHES)) {
    try {
      const assessment = await assessPlace(deps, watch.point);
      const wasAtRisk = watch.lastLevel !== undefined && ALERT_LEVELS.includes(watch.lastLevel);
      if (ALERT_LEVELS.includes(assessment.level) && !wasAtRisk) {
        const headline = guidanceFor(assessment.level);
        await deps.publishAlert?.(
          watch.key,
          `Vellam: ${assessment.level} flood risk at ${watch.name}`,
          [
            `${headline.headline}: ${watch.name}.`,
            '',
            ...assessment.evidence.map((item) => `- ${item.statement}`),
            '',
            'What to do:',
            ...headline.actions.map((action) => `- ${action}`),
          ].join('\n'),
        );
      }
      if (assessment.level !== watch.lastLevel) await deps.repository.saveWatch({ ...watch, lastLevel: assessment.level });
    } catch (error) {
      console.error('Watched street could not be assessed', { street: watch.key, error });
    }
    await deps.pause?.();
  }
}

export async function citySnapshot(deps: ServiceDependencies, date?: string, cityId?: string): Promise<Snapshot> {
  const city = cityId === undefined ? CHENNAI : cityById(cityId, deps.cities);
  const snapshot = await deps.repository.getSnapshot(datasetKey(city, date ?? LIVE_SNAPSHOT));
  if (snapshot === undefined) {
    throw new HttpError(404, date === undefined ? 'The city snapshot has not been built yet' : `No replay is stored for ${date}`);
  }
  if (cityId === CHENNAI.id && date === undefined) {
    const names = new Set(city.places.map(p => p.name));
    return { ...snapshot, places: snapshot.places.filter(p => p.kind === 'LOCALITY'), missing: snapshot.missing.filter(name => names.has(name)) };
  }
  return snapshot;
}

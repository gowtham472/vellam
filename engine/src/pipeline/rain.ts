/**
 * Stage 2 of an assessment: the rain. Live, it is the forecast with three days already
 * fallen in front of it; for a replay, the historical record laid out the same way.
 *
 * The forecast is the one input an assessment cannot do without, so it alone has a
 * fallback. Every successful fetch is kept per place; when the source is down, the last
 * one is used for up to `STALE_FORECAST_HOURS`, and the answer is marked stale with the
 * time it was fetched. Past that, a forecast is too old to act on and the request fails.
 */
import type { Point, StoredForecast } from '../core/types.ts';
import type { RainSeries, ServiceDependencies } from '../ports.ts';
import { chennaiHour } from '../sources/open-meteo.ts';

export const STALE_FORECAST_HOURS = 12;

export interface RainInput {
  readonly rain: RainSeries;
  /** Set when the forecast is a kept one because the source failed. */
  readonly staleSince?: string;
}

export async function liveRain(deps: ServiceDependencies, point: Point, now: Date): Promise<RainInput> {
  try {
    const rain = await deps.fetchForecast(point, now);
    try {
      await deps.repository.saveForecast(point, { series: rain.series, fetchedAt: now.toISOString() });
    } catch (error) {
      console.error('A forecast could not be kept for later', { error });
    }
    return { rain };
  } catch (error) {
    const kept = await keptForecast(deps, point, now);
    if (kept === undefined) throw error;
    console.warn(`Forecast unavailable (${error instanceof Error ? error.message : String(error)}); using the one fetched at ${kept.staleSince ?? 'an earlier hour'}`);
    return kept;
  }
}

async function keptForecast(deps: ServiceDependencies, point: Point, now: Date): Promise<RainInput | undefined> {
  let stored: StoredForecast | undefined;
  try {
    stored = await deps.repository.getForecast(point);
  } catch {
    return undefined;
  }
  if (stored === undefined) return undefined;
  const ageHours = (now.getTime() - Date.parse(stored.fetchedAt)) / 3_600_000;
  if (!(ageHours >= 0 && ageHours <= STALE_FORECAST_HOURS)) return undefined;
  const nowIndex = stored.series.findIndex((hour) => hour.time === chennaiHour(now));
  if (nowIndex < 72 || nowIndex + 48 > stored.series.length) return undefined;
  const needed = stored.series.slice(nowIndex - 72, nowIndex + 48);
  if (needed.some((hour, i) => !Number.isFinite(hour.mm) || hour.mm < 0 ||
      hour.time !== chennaiHour(new Date(now.getTime() + (i - 72) * 3_600_000)))) return undefined;
  return { rain: { series: [...stored.series], nowIndex }, staleSince: stored.fetchedAt };
}

export async function replayRain(deps: ServiceDependencies, point: Point, date: string): Promise<RainInput> {
  return { rain: await deps.fetchReplay(point, date) };
}

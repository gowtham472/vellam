import { awsDependencies } from '../dependencies.ts';
import { checkOnPeople } from '../../features/checkins.ts';
import { readDate } from '../http.ts';
import { buildSnapshot } from '../../pipeline/snapshot.ts';

/**
 * Open-Meteo counts requests per minute. A snapshot asks about every locality in a row, so
 * it waits between them; the first run also fetches each place's terrain, which later runs
 * read from DynamoDB.
 */
const deps = awsDependencies({ pauseMs: 1200 });

/**
 * Invoked by EventBridge Scheduler with no input to refresh the live snapshot, or by hand
 * with `{ "date": "2023-12-04" }` to store the replay of a past storm.
 */
export async function handler(
  event: { date?: string; city?: string; refreshOnly?: boolean } | undefined,
): Promise<{ basis: string; from: string; places: number; atRisk: number; missing: readonly string[] }> {
  const date = readDate(event?.date);
  if (event?.date !== undefined && !date) throw new Error('Empty replay date');
  if (event?.refreshOnly !== undefined && typeof event.refreshOnly !== 'boolean') throw new Error('Invalid refresh mode');
  const snapshot = await buildSnapshot(deps, date, event?.city, event?.refreshOnly);
  if (date === undefined && event?.city === undefined && !event?.refreshOnly) await checkOnPeople(deps);
  return {
    basis: snapshot.basis,
    from: snapshot.from,
    places: snapshot.places.length,
    atRisk: snapshot.places.filter((place) => place.level === 'HIGH' || place.level === 'SEVERE').length,
    missing: snapshot.missing,
  };
}

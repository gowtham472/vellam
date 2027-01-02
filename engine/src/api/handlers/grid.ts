import { awsDependencies } from '../dependencies.ts';
import { buildGrid } from '../../pipeline/grid.ts';

/**
 * Invoked hourly by EventBridge Scheduler. Each weather area is one Open-Meteo call, and a
 * cell seen for the first time costs one terrain call, so the short pause keeps a run under
 * the per-minute limit; `NEW_PLACES_PER_RUN` keeps the first runs inside the time limit.
 */
const deps = awsDependencies({ pauseMs: 400 });

export async function handler(event?: { city?: string }): Promise<{ cells: number; pending: number; failed: number; stale: boolean }> {
  const grid = await buildGrid(deps, event?.city !== undefined ? { city: event.city } : {});
  return { cells: grid.cells.length, pending: grid.pending, failed: grid.failed, stale: grid.stale };
}

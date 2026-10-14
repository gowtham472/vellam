import type { SeaLevel } from './types.ts';

/**
 * Tide lock. Rivers and storm drains in a coastal city empty into the sea, and at high tide
 * the sea stands higher than their outfalls, so the same rain floods more. When heavy rain
 * meets high tide, the window counts one more exposure factor.
 */

/** Ground at or below this height, near the sea, counts as tidal. Heights include rooftops. */
export const TIDAL_GROUND_METRES = 10;

/**
 * High tide is the top third of the forecast range. Tides on India's east coast range less
 * than a metre, so a fixed height would mean nothing from one coast to the other.
 */
export const HIGH_TIDE_SHARE = 2 / 3;

/** The sea level above which the tide counts as high, or undefined with no usable range. */
export function highTideMark(sea: SeaLevel): number | undefined {
  const levels = sea.hours.map((hour) => hour.metres);
  if (levels.length === 0) return undefined;
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  if (high - low < 0.05) return undefined;
  return low + HIGH_TIDE_SHARE * (high - low);
}

/** The highest sea level forecast in the hours from `start` up to `end`. */
export function highestSea(sea: SeaLevel, start: string, end: string): number | undefined {
  const levels = sea.hours.filter((hour) => hour.time >= start && hour.time < end).map((hour) => hour.metres);
  return levels.length === 0 ? undefined : Math.max(...levels);
}

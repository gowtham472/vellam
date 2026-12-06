import type { PlaceSummary, Point } from '../core/types.ts';
import { isInsideMap, nearestFloodedStreet, type FloodHistory, type WaterMap } from '../core/water.ts';
import floodData from './chennai-flooded-2015.json' with { type: 'json' };
import placesData from './chennai-places.json' with { type: 'json' };
import citiesData from './india-cities.json' with { type: 'json' };
import waterData from './chennai-water.json' with { type: 'json' };

/**
 * Reference data bundled with the engine: built offline by `scripts/*.py`, versioned with
 * the code, and read-only at run time. Changing a file here changes assessments, so it
 * goes through review and the backtest like a code change.
 */

export const WATER_MAP = waterData as unknown as WaterMap;
export const FLOOD_HISTORY = floodData as unknown as FloodHistory;

export interface ListedPlace {
  readonly name: string;
  readonly kind: PlaceSummary['kind'];
  readonly lat: number;
  readonly lon: number;
}

export const LOCALITIES: readonly ListedPlace[] = placesData.places.map((place) => ({ ...place, kind: 'LOCALITY' }));
export const CITIES: readonly ListedPlace[] = citiesData.places.map((place) => ({ ...place, kind: 'CITY' }));

export function listPlaces(): readonly ListedPlace[] {
  return [...LOCALITIES, ...CITIES];
}

/** True when the place is inside the area the Chennai maps cover. */
export function isMapped(point: Point): boolean {
  return isInsideMap(WATER_MAP, point);
}

/** Metres to the nearest street marked as flooded in December 2015, for a place inside the Chennai maps. */
export function floodedStreetNear(point: Point): number | undefined {
  return isMapped(point) ? nearestFloodedStreet(FLOOD_HISTORY, point) : undefined;
}

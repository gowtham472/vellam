import type { PlaceSummary, Point } from '../core/types.ts';
import { isInsideMap, nearestFloodedStreet, type FloodHistory, type WaterMap } from '../core/water.ts';
import floodData from './chennai-flooded-2015.json' with { type: 'json' };
import placesData from './chennai-places.json' with { type: 'json' };
import citiesData from './india-cities.json' with { type: 'json' };
import waterData from './chennai-water.json' with { type: 'json' };
import configured from './city-packs.json' with { type: 'json' };
import { parseCityPacks, type CityPack } from './cities.ts';
import { HttpError } from '../api/http.ts';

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

export const CHENNAI: CityPack = {
  id: 'chennai', name: 'Chennai', revision: '1', places: LOCALITIES,
  water: { ...WATER_MAP, source: 'https://www.openstreetmap.org/copyright' },
  history: { ...FLOOD_HISTORY, through: '2015-12-31', source: floodData.link },
  grid: { south: 12.86, west: 80.12, north: 13.22, east: 80.32, step: 0.01 },
};
export const CITY_PACKS = [CHENNAI, ...parseCityPacks(configured, CHENNAI)];

export function cityById(id: string, packs = CITY_PACKS as readonly CityPack[]): CityPack {
  const city = packs.find((pack) => pack.id === id);
  if (!city) throw new HttpError(400, 'Unknown city. See /cities for available maps.');
  return city;
}

export function cityAt(point: Point, packs: readonly CityPack[] = CITY_PACKS): CityPack | undefined {
  return packs.find((pack) => isInsideMap(pack.water, point));
}

export function localities(city: CityPack): ListedPlace[] {
  return city.places.map(({ name, lat, lon }) => ({ name, lat, lon, kind: 'LOCALITY' }));
}

export function listPlaces(city?: CityPack): readonly ListedPlace[] {
  return city ? localities(city) : [...LOCALITIES, ...CITIES];
}

export function datasetKey(city: CityPack | undefined, key: string): string {
  return !city || city.id === CHENNAI.id ? key : `${city.id}#${city.revision}#${key}`;
}

/** True when the place is inside the area the Chennai maps cover. */
export function isMapped(point: Point): boolean {
  return cityAt(point) !== undefined;
}

/** Metres to the nearest street marked as flooded in December 2015, for a place inside the Chennai maps. */
export function floodedStreetNear(point: Point, packs?: readonly CityPack[]): number | undefined {
  const history = cityAt(point, packs)?.history;
  return history && isInsideMap(history, point) ? nearestFloodedStreet(history, point) : undefined;
}

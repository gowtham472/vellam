import { useEffect, useMemo, useRef, useState } from 'react';
import { distanceMetres } from '../../engine/src/core/geo.ts';
import type { Point } from '../../engine/src/core/types.ts';
import type { TeamStop } from './team-link.ts';

/**
 * The route a rescue team follows on its map: along the roads, from where the team stands
 * through each stop still waiting, in the ward's order. The road route comes from the
 * FOSSGIS OSRM server on OpenStreetMap data, and is kept on the phone so it is still there
 * when the network goes. With no route at all, the legs are drawn straight and say so.
 */

// The walking profile: the shortest way along streets, both ways down one-way roads, no
// expressways. A boat or a truck in a flood goes the short way, not the fast car way.
const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const SAVED = 'vellam-team-route-v2:';
/** Ask again once the team has moved this far from where the last route started. */
const REROUTE_METRES = 400;

export interface TeamRoute {
  /** road: fetched now; saved: fetched earlier, kept on the phone; straight: no road route. */
  readonly kind: 'road' | 'saved' | 'straight';
  readonly path: readonly (readonly [number, number])[];
  readonly metres: number;
  /** Walking time from the router; not shown, since a boat or truck moves at its own pace. */
  readonly seconds?: number;
}

interface Saved {
  readonly start: Point;
  readonly path: [number, number][];
  readonly metres: number;
  readonly seconds: number;
}

function straight(points: readonly Point[]): TeamRoute {
  let metres = 0;
  points.forEach((point, i) => {
    const previous = points[i - 1];
    if (previous !== undefined) metres += distanceMetres(previous, point);
  });
  return { kind: 'straight', path: points.map((point) => [point.lon, point.lat] as const), metres };
}

function readSaved(key: string): Saved | undefined {
  try {
    const raw = localStorage.getItem(SAVED + key);
    return raw === null ? undefined : (JSON.parse(raw) as Saved);
  } catch {
    return undefined;
  }
}

function save(key: string, value: Saved): void {
  try {
    localStorage.setItem(SAVED + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the route is simply not kept for offline use.
  }
}

async function fetchRoad(points: readonly Point[], signal: AbortSignal): Promise<Saved | undefined> {
  const coords = points.map((point) => `${point.lon.toFixed(6)},${point.lat.toFixed(6)}`).join(';');
  const response = await fetch(`${ROUTER}/${coords}?overview=full&geometries=geojson`, { signal });
  if (!response.ok) return undefined;
  const body = (await response.json()) as { code?: string; routes?: { geometry: { coordinates: [number, number][] }; distance: number; duration: number }[] };
  const route = body.routes?.[0];
  if (body.code !== 'Ok' || route === undefined) return undefined;
  const start = points[0];
  if (start === undefined) return undefined;
  return { start, path: route.geometry.coordinates, metres: route.distance, seconds: route.duration };
}

/** The team's route, by road when it can be had, and redrawn as stops are rescued. */
export function useTeamRoute(me: Point | undefined, stops: readonly TeamStop[], rescued: ReadonlySet<string>, online: boolean): TeamRoute {
  const left = useMemo(() => stops.filter((stop) => !rescued.has(stop.id)), [stops, rescued]);
  const key = left.map((stop) => stop.id).join(',');
  const points = useMemo(() => (me === undefined ? [...left] : [me, ...left]), [me, left]);
  const [road, setRoad] = useState<{ key: string; saved: Saved; fresh: boolean } | undefined>(() => {
    const saved = readSaved(key);
    return saved === undefined ? undefined : { key, saved, fresh: false };
  });
  const asked = useRef<{ key: string; from: Point | undefined } | undefined>(undefined);
  const failedAt = useRef(0);

  useEffect(() => {
    if (road?.key !== key) {
      const saved = readSaved(key);
      setRoad(saved === undefined ? undefined : { key, saved, fresh: false });
    }
    // Only the set of stops left decides which saved route applies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!online || points.length < 2 || Date.now() - failedAt.current < 30_000) return;
    // Ask when the stops change, when GPS first arrives, and when the team has moved on;
    // not on every GPS update.
    const last = asked.current;
    const moved = me !== undefined && (last?.from === undefined || distanceMetres(last.from, me) > REROUTE_METRES);
    if (last !== undefined && last.key === key && !moved) return;
    const ask = { key, from: me };
    asked.current = ask;
    fetchRoad(points, AbortSignal.timeout(15_000))
      .then((saved) => {
        if (saved === undefined) failedAt.current = Date.now();
        if (saved === undefined || asked.current !== ask) return;
        save(key, saved);
        setRoad({ key, saved, fresh: true });
      })
      .catch(() => {
        // No route this time: the saved one, or straight legs, stay on the map; try again later.
        failedAt.current = Date.now();
        if (asked.current === ask) asked.current = undefined;
      });
  }, [online, key, me, points]);

  return useMemo(() => {
    if (road === undefined || road.key !== key) return straight(points);
    const { saved } = road;
    // Join the team's live position to where the road route starts.
    const path: (readonly [number, number])[] = me === undefined ? saved.path : [[me.lon, me.lat], ...saved.path];
    return { kind: road.fresh ? 'road' : 'saved', path, metres: saved.metres, seconds: saved.seconds };
  }, [road, key, points, me]);
}

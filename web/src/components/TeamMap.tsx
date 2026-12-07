import 'maplibre-gl/dist/maplibre-gl.css';
import { AttributionControl, LngLatBounds, Map as GlMap, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import type { Point } from '../../../engine/src/core/types.ts';
import type { TeamStop } from '../team-link.ts';
import type { TeamRoute } from '../team-route.ts';

// The map engine parses tiles in a worker; a bundler cannot find that file by itself.
setWorkerUrl(workerUrl);

const STYLE = 'https://tiles.openfreemap.org/styles/bright';

interface Props {
  /** The team's own GPS position, when the phone has one. */
  readonly me: Point | undefined;
  /** Every stop in the job, in the order the ward gave it. */
  readonly stops: readonly TeamStop[];
  /** Stops already marked rescued: left on the map, taken off the route. */
  readonly rescued: ReadonlySet<string>;
  /** The path to draw: by road when there is one, else straight legs. */
  readonly route: TeamRoute;
  /** The map could not load (no network and nothing cached): show something else instead. */
  readonly onFail: () => void;
}

function line(path: TeamRoute['path']) {
  return { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: path.map(([lon, lat]) => [lon, lat]) } };
}

/**
 * The job on a street map: the team's position, each stop numbered as in the list, and the
 * route between them: along the roads when a road route is known, else straight legs.
 */
export function TeamMap({ me, stops, rescued, route, onFail }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<GlMap | null>(null);
  const [ready, setReady] = useState(false);
  const stopMarkers = useRef<Marker[]>([]);
  const meMarker = useRef<Marker | null>(null);
  const fitted = useRef<'stops' | 'me' | 'road' | undefined>(undefined);
  const failed = useRef(onFail);
  failed.current = onFail;

  useEffect(() => {
    if (container.current === null) return;
    const first = stops[0];
    const created = new GlMap({
      container: container.current,
      style: STYLE,
      center: first === undefined ? [80.25, 13.05] : [first.lon, first.lat],
      zoom: 14,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    created.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    created.touchZoomRotate.disableRotation();
    // The style could not be fetched: there is no map to show without a network.
    const timer = window.setTimeout(() => {
      if (!created.isStyleLoaded()) failed.current();
    }, 8000);
    created.on('error', () => {
      if (!created.isStyleLoaded()) failed.current();
    });
    created.on('load', () => {
      window.clearTimeout(timer);
      created.addSource('route', { type: 'geojson', data: line([]) });
      created.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } });
      created.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0a0a0a', 'line-width': 4, 'line-dasharray': [2, 1.2] } });
      setReady(true);
    });
    map.current = created;
    return () => {
      window.clearTimeout(timer);
      created.remove();
      map.current = null;
    };
    // The map is made once; the route and markers update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stops: numbered squares, red for life-threatening, faded once rescued.
  useEffect(() => {
    const current = map.current;
    if (current === null) return;
    for (const marker of stopMarkers.current) marker.remove();
    stopMarkers.current = stops.map((stop, index) => {
      const element = document.createElement('span');
      element.className = `team-pin team-${stop.priority.toLowerCase()}${rescued.has(stop.id) ? ' team-pin-done' : ''}`;
      element.textContent = String(index + 1);
      element.setAttribute('aria-label', `Stop ${String(index + 1)}, ${stop.priority}`);
      return new Marker({ element }).setLngLat([stop.lon, stop.lat]).addTo(current);
    });
  }, [stops, rescued]);

  // The team's own position.
  useEffect(() => {
    const current = map.current;
    if (current === null || me === undefined) return;
    if (meMarker.current === null) {
      const element = document.createElement('span');
      element.className = 'team-me';
      element.setAttribute('aria-label', 'You');
      meMarker.current = new Marker({ element }).setLngLat([me.lon, me.lat]).addTo(current);
    } else meMarker.current.setLngLat([me.lon, me.lat]);
  }, [me]);

  // The route, redrawn as the team moves and as stops are rescued; framed once.
  useEffect(() => {
    const current = map.current;
    if (current === null || !ready) return;
    (current.getSource('route') as GeoJSONSource | undefined)?.setData(line(route.path));
    current.setPaintProperty('route', 'line-dasharray', route.kind === 'straight' ? [2, 1.2] : [1, 0]);
    current.setPaintProperty('route', 'line-color', route.kind === 'straight' ? '#0a0a0a' : '#2f6bff');
    // Frame everything once, and again when the road route first arrives.
    const stage = me === undefined ? 'stops' : route.kind === 'straight' ? 'me' : 'road';
    if (fitted.current === stage || (fitted.current === 'road' && stage !== 'road')) return;
    const all = [...stops, ...(me === undefined ? [] : [me]), ...route.path.map(([lon, lat]) => ({ lat, lon }))];
    if (all.length === 0) return;
    const bounds = new LngLatBounds();
    for (const point of all) bounds.extend([point.lon, point.lat]);
    current.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 0 });
    fitted.current = stage;
  }, [ready, me, stops, route]);

  return <div ref={container} className="team-map" role="region" aria-label="Map of the route" />;
}

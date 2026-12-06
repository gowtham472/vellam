import 'maplibre-gl/dist/maplibre-gl.css';
import { AttributionControl, Map as GlMap, Marker, setWorkerUrl, type ImageSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef } from 'react';
import type { Level, PlaceSummary, Point } from '../../../engine/src/core/types.ts';
import { reachLevels } from '../../../engine/src/core/inundation.ts';
import { LEVEL } from '../level.ts';
import { CLEAR_PIXEL, heightAt, loadGround, pixelOf, SIZE, TERRAIN_TILES, waterImage, waterSources, type Ground } from '../views/TerrainView.tsx';

// The map engine parses tiles in a worker; a bundler cannot find that file by itself.
setWorkerUrl(workerUrl);

export type Region = 'CHENNAI' | 'INDIA';

export const REGIONS: Record<Region, { centre: Point; zoom: number; label: string }> = {
  CHENNAI: { centre: { lat: 13.0, lon: 80.21 }, zoom: 10.4, label: 'Chennai' },
  INDIA: { centre: { lat: 22.2, lon: 80.5 }, zoom: 3.9, label: 'India' },
};

/**
 * OpenFreeMap vector styles: open data, no key and no per-load billing, so a flood-day
 * surge costs nothing. "bright" has the teal water and green parks that make a city
 * readable at a glance; "dark" follows the dark theme.
 */
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/bright',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

/** What the screen around the map may ask of it. */
export interface MapControl {
  flyTo(point: Point, zoom?: number): void;
  zoom(): number;
  centre(): Point;
}

/** What the 3D water model found around the place in focus. */
export interface WaterInfo {
  /** The lowest ground in the area modelled, where the slider starts. */
  readonly lowest: number;
  /** Ground height at the place in focus. */
  readonly here: number;
  /** The water level at which water from mapped rivers, lakes or the sea first reaches the place. */
  readonly reachesHere: number;
  /** Mapped water features the flood spreads from. */
  readonly sources: number;
}

/** Heights are stretched in 3D, or Chennai's few metres of relief would not show at all. */
const EXAGGERATION = 4;

interface Props {
  readonly places: readonly PlaceSummary[];
  /** Which six-hour window to colour the places by; undefined shows each place's worst level. */
  readonly frame?: number;
  readonly selected?: Point;
  readonly user?: Point;
  readonly region: Region;
  /** Bumped to fly back to the region, for the region picker. */
  readonly regionNonce: number;
  readonly dark: boolean;
  readonly onSelectPlace: (place: PlaceSummary) => void;
  readonly onPickPoint: (point: Point) => void;
  /** Where on screen the selected point is, for the card that points at it. */
  readonly onAnchor: (anchor: { x: number; y: number } | undefined) => void;
  readonly onReady?: (control: MapControl) => void;
  /** Tilted 3D view with terrain, buildings and the water model around `focus`. */
  readonly threeD?: boolean;
  readonly focus?: Point;
  /** Water level in metres for the 3D water model; undefined hides the water. */
  readonly waterLevel?: number;
  readonly onWater?: (info: WaterInfo | undefined) => void;
}

export function levelAt(place: PlaceSummary, frame: number | undefined): Level {
  return (frame === undefined ? undefined : place.timeline[frame]) ?? place.level;
}

function pinElement(className: string, colour: string | undefined, size: number, title: string): HTMLElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'pin-button';
  element.style.width = `${String(size)}px`;
  element.style.height = `${String(size)}px`;
  element.title = title;
  element.setAttribute('aria-label', title);
  element.innerHTML = `<span class="${className}"${colour === undefined ? '' : ` style="--pin:${colour}"`}><span class="pin-core"></span></span>`;
  return element;
}

function same(a: Point, b: Point): boolean {
  return Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lon - b.lon) < 1e-6;
}

/**
 * The full-screen map, on MapLibre GL. Places are HTML markers, so each pin is a real
 * button a keyboard can reach and a screen reader can name.
 */
export function FloodMap({ places, frame, selected, user, region, regionNonce, dark, onSelectPlace, onPickPoint, onAnchor, onReady, threeD = false, focus, waterLevel, onWater }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<GlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const handlers = useRef({ onSelectPlace, onPickPoint, onAnchor });
  handlers.current = { onSelectPlace, onPickPoint, onAnchor };
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    if (container.current === null) return;
    const start = REGIONS[region].centre;
    const created = new GlMap({
      container: container.current,
      style: dark ? STYLES.dark : STYLES.light,
      center: [start.lon, start.lat],
      zoom: REGIONS[region].zoom,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    created.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    created.touchZoomRotate.disableRotation();
    created.on('click', (event) => {
      handlers.current.onPickPoint({ lat: event.lngLat.lat, lon: event.lngLat.lng });
    });
    const anchor = () => {
      const point = selectedRef.current;
      if (point === undefined) return handlers.current.onAnchor(undefined);
      const xy = created.project([point.lon, point.lat]);
      handlers.current.onAnchor({ x: xy.x, y: xy.y });
    };
    created.on('move', anchor);
    created.on('resize', anchor);
    map.current = created;
    onReady?.({
      flyTo: (point, zoom) => created.flyTo({ center: [point.lon, point.lat], zoom: zoom ?? Math.max(created.getZoom(), 12.5), duration: 700, essential: true }),
      zoom: () => created.getZoom(),
      centre: () => {
        const centre = created.getCenter();
        return { lat: centre.lat, lon: centre.lng };
      },
    });
    return () => {
      created.remove();
      map.current = null;
    };
    // The map is made once; the style and region change below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstStyle = useRef(true);
  useEffect(() => {
    if (firstStyle.current) {
      firstStyle.current = false;
      return;
    }
    map.current?.setStyle(dark ? STYLES.dark : STYLES.light);
  }, [dark]);

  useEffect(() => {
    if (regionNonce === 0) return;
    const { centre, zoom } = REGIONS[region];
    map.current?.flyTo({ center: [centre.lon, centre.lat], zoom, duration: 800 });
  }, [region, regionNonce]);

  useEffect(() => {
    const current = map.current;
    if (current === null) return;
    for (const marker of markers.current) marker.remove();
    markers.current = [];
    const add = (element: HTMLElement, point: Point) => {
      markers.current.push(new Marker({ element }).setLngLat([point.lon, point.lat]).addTo(current));
    };
    if (user !== undefined) {
      const element = document.createElement('span');
      element.className = 'you-are-here';
      element.innerHTML = '<span></span>';
      add(element, user);
    }
    // Lower levels first, so the most urgent pins draw on top.
    const order = [...places].sort((a, b) => LEVEL_RANK[levelAt(a, frame)] - LEVEL_RANK[levelAt(b, frame)]);
    for (const place of order) {
      const level = levelAt(place, frame);
      const isSelected = selected !== undefined && same(selected, place.point);
      const element = pinElement(
        `pin pin-${level.toLowerCase()}${isSelected ? ' pin-selected' : ''}`,
        LEVEL[level].colour,
        isSelected ? 44 : place.kind === 'CITY' ? 22 : 28,
        `${place.name}: ${level}`,
      );
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        handlers.current.onSelectPlace(place);
      });
      add(element, place.point);
    }
    if (selected !== undefined && !places.some((place) => same(place.point, selected))) {
      add(pinElement('pin pin-pick pin-selected', undefined, 44, 'Picked spot'), selected);
    }
    if (selected === undefined) handlers.current.onAnchor(undefined);
    else {
      const xy = current.project([selected.lon, selected.lat]);
      handlers.current.onAnchor({ x: xy.x, y: xy.y });
    }
  }, [places, frame, selected, user]);

  // 3D: terrain from the same height tiles the water model reads, 3D buildings from the map's
  // own vector tiles, and a tilted camera. Turning it off lays the map flat again.
  useEffect(() => {
    const current = map.current;
    if (current === null) return;
    const apply = () => {
      if (threeD) {
        if (current.getSource('vellam-dem') === undefined) {
          current.addSource('vellam-dem', { type: 'raster-dem', tiles: [TERRAIN_TILES], tileSize: 256, maxzoom: 15, encoding: 'terrarium' });
        }
        current.setTerrain({ source: 'vellam-dem', exaggeration: EXAGGERATION });
        if (current.getLayer('vellam-buildings') === undefined && current.getSource('openmaptiles') !== undefined) {
          current.addLayer({
            id: 'vellam-buildings',
            type: 'fill-extrusion',
            source: 'openmaptiles',
            'source-layer': 'building',
            minzoom: 13,
            paint: {
              'fill-extrusion-color': dark ? '#2a3550' : '#dfe4ee',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.9,
            },
          });
        }
        current.dragRotate.enable();
        const at = focusRef.current ?? { lat: current.getCenter().lat, lon: current.getCenter().lng };
        current.easeTo({ center: [at.lon, at.lat], zoom: Math.max(current.getZoom(), 15), pitch: 62, bearing: -20, duration: 900 });
      } else {
        current.setTerrain(null);
        for (const layer of ['vellam-water', 'vellam-buildings']) if (current.getLayer(layer) !== undefined) current.removeLayer(layer);
        if (current.getSource('vellam-water') !== undefined) current.removeSource('vellam-water');
        current.dragRotate.disable();
        current.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      }
    };
    if (current.isStyleLoaded()) apply();
    else current.once('style.load', apply);
  }, [threeD, dark]);

  const focusRef = useRef(focus);
  focusRef.current = focus;
  const ground = useRef<Ground | undefined>(undefined);
  const reach = useRef<Float32Array | undefined>(undefined);
  const levelRef = useRef(waterLevel);
  levelRef.current = waterLevel;
  const onWaterRef = useRef(onWater);
  onWaterRef.current = onWater;
  const focusKey = focus === undefined ? '' : `${focus.lat.toFixed(4)},${focus.lon.toFixed(4)}`;

  const drawWater = () => {
    const current = map.current;
    const block = ground.current;
    const levels = reach.current;
    if (current === null || block === undefined || levels === undefined) return;
    const level = levelRef.current;
    const source = current.getSource('vellam-water') as ImageSource | undefined;
    source?.updateImage({ url: level === undefined ? CLEAR_PIXEL : waterImage(block, levels, level) });
  };

  // The water model for the area around the place in focus: where water from mapped rivers,
  // lakes and the sea can reach at each level (engine/src/core/inundation.ts).
  useEffect(() => {
    const current = map.current;
    if (current === null || !threeD) {
      onWaterRef.current?.(undefined);
      return;
    }
    const at = focusRef.current ?? { lat: current.getCenter().lat, lon: current.getCenter().lng };
    let cancelled = false;
    loadGround(at).then(
      (block) => {
        if (cancelled) return;
        const compute = () => {
          if (cancelled) return;
          const sources = waterSources(current, block);
          const levels = reachLevels(block.heights, SIZE, SIZE, sources.mask);
          ground.current = block;
          reach.current = levels;
          const coordinates: [[number, number], [number, number], [number, number], [number, number]] = [
            [block.west, block.north],
            [block.east, block.north],
            [block.east, block.south],
            [block.west, block.south],
          ];
          if (current.getLayer('vellam-water') !== undefined) current.removeLayer('vellam-water');
          if (current.getSource('vellam-water') !== undefined) current.removeSource('vellam-water');
          current.addSource('vellam-water', { type: 'image', url: CLEAR_PIXEL, coordinates });
          current.addLayer(
            { id: 'vellam-water', type: 'raster', source: 'vellam-water', paint: { 'raster-opacity': 0.85, 'raster-fade-duration': 0 } },
            current.getLayer('vellam-buildings') === undefined ? undefined : 'vellam-buildings',
          );
          const [x, y] = pixelOf(block, at);
          const index = Math.min(SIZE - 1, Math.max(0, y)) * SIZE + Math.min(SIZE - 1, Math.max(0, x));
          let lowest = Number.POSITIVE_INFINITY;
          for (const height of block.heights) if (height < lowest) lowest = height;
          onWaterRef.current?.({ lowest: Math.max(0, Math.floor(lowest)), here: heightAt(block, at), reachesHere: levels[index] ?? Number.POSITIVE_INFINITY, sources: sources.features });
          drawWater();
        };
        // The water features come from the map's tiles, so wait until the camera has settled there.
        current.once('idle', compute);
      },
      () => onWaterRef.current?.(undefined),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threeD, focusKey, dark]);

  useEffect(drawWater, [waterLevel]);

  return <div ref={container} className="flood-map" role="region" aria-label="Flood risk map" />;
}

const LEVEL_RANK: Record<Level, number> = { LOW: 0, WATCH: 1, HIGH: 2, SEVERE: 3 };

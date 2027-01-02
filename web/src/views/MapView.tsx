import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatHour } from '../../../engine/src/core/assess.ts';
import type { Level, PlaceSummary, Point, Snapshot } from '../../../engine/src/core/types.ts';
import { api } from '../api.ts';
import { placeLink } from '../App.tsx';
import { FloodMap, levelAt, REGIONS, type MapControl, type Region, type WaterInfo } from '../components/FloodMap.tsx';
import { Finder } from '../components/Finder.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { locateThen, SEARCH_EVENT } from '../components/Shell.tsx';
import {
  ArrowRightIcon,
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  CloseIcon,
  CloudRainIcon,
  CubeIcon,
  FilterIcon,
  LocateIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PauseIcon,
  PlayIcon,
  WarningIcon,
} from '../icons.tsx';
import { LEVEL, LEVELS } from '../level.ts';
import { stormName } from '../storms.ts';

const FRAME_MS = 900;
const RANK: Record<Level, number> = { LOW: 0, WATCH: 1, HIGH: 2, SEVERE: 3 };

type Selection = { kind: 'place'; place: PlaceSummary } | { kind: 'point'; point: Point; label: string };

function same(a: Point, b: Point): boolean {
  return Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lon - b.lon) < 1e-6;
}

/** Level chip with its icon, so a level never depends on colour alone. */
export function LevelChip({ level }: { level: Level }) {
  const LevelIcon = LEVEL[level].icon;
  return (
    <span className="level-chip" style={{ background: LEVEL[level].colour }}>
      <LevelIcon weight="bold" /> {level}
    </span>
  );
}

function MiniTimeline({ timeline, frame }: { timeline: readonly Level[]; frame: number | undefined }) {
  return (
    <div className="mini-timeline" aria-hidden="true">
      {timeline.map((level, index) => (
        <span key={index} className={frame === index ? 'current' : ''} style={{ background: LEVEL[level].colour, height: `${String(28 + RANK[level] * 24)}%` }} />
      ))}
    </div>
  );
}

/**
 * The live flood map, full screen: the city as coloured pins, a card for the place
 * picked, and the places at risk in a row along the bottom, most urgent first. With a
 * date it replays a past storm instead.
 */
export function MapView({ date, start3d }: { date?: string; start3d?: Point }) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState<string>();
  const [region, setRegion] = useState<Region>('CHENNAI');
  const [regionNonce, setRegionNonce] = useState(0);
  const [frame, setFrame] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const [selection, setSelection] = useState<Selection | undefined>(() => (start3d === undefined ? undefined : { kind: 'point', point: start3d, label: 'This spot' }));
  const [threeD, setThreeD] = useState(start3d !== undefined);
  const [water, setWater] = useState<WaterInfo>();
  const [waterLevel, setWaterLevel] = useState<number>();
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();
  const [user, setUser] = useState<Point>();
  const [notice, setNotice] = useState<string>();
  const [panel, setPanel] = useState<'search' | 'layers'>();
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(() => document.documentElement.dataset['theme'] === 'dark');
  const map = useRef<MapControl | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const loadId = useRef(0);

  const load = useCallback(() => {
    const id = ++loadId.current;
    setSnapshot(undefined);
    setFrame(undefined);
    setPlaying(false);
    setError(undefined);
    api.city(date).then((next) => {
      if (id === loadId.current) setSnapshot(next);
    }, (reason: unknown) => {
      if (id === loadId.current) setError(reason instanceof Error ? reason.message : String(reason));
    });
  }, [date]);

  useEffect(() => {
    load();
    return () => { loadId.current += 1; };
  }, [load]);

  // Follows the theme switch, so the basemap goes dark with the page.
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.dataset['theme'] === 'dark'));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const open = () => setPanel('search');
    window.addEventListener(SEARCH_EVENT, open);
    return () => window.removeEventListener(SEARCH_EVENT, open);
  }, []);

  useEffect(() => {
    if (panel === 'search') window.setTimeout(() => searchInput.current?.focus(), 30);
    if (panel === undefined) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanel(undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);

  const frames = snapshot?.windowStarts.length ?? 0;
  useEffect(() => {
    if (!playing || frames === 0) return;
    const timer = window.setInterval(() => {
      setFrame((current) => {
        const next = (current ?? -1) + 1;
        if (next >= frames) {
          setPlaying(false);
          return undefined;
        }
        return next;
      });
    }, FRAME_MS);
    return () => window.clearInterval(timer);
  }, [playing, frames]);

  const places = useMemo(() => {
    const all = snapshot?.places ?? [];
    return region === 'CHENNAI' ? all.filter((place) => place.kind === 'LOCALITY') : all;
  }, [snapshot, region]);

  /** Most urgent first; within a level, the wettest. */
  const ranked = useMemo(
    () => [...places].sort((a, b) => RANK[levelAt(b, frame)] - RANK[levelAt(a, frame)] || b.worst24hMm - a.worst24hMm),
    [places, frame],
  );
  const counts = useMemo(() => {
    const tally: Record<Level, number> = { LOW: 0, WATCH: 0, HIGH: 0, SEVERE: 0 };
    for (const place of places) tally[levelAt(place, frame)] += 1;
    return tally;
  }, [places, frame]);

  const selectedPoint = selection === undefined ? undefined : selection.kind === 'place' ? selection.place.point : selection.point;
  const focusPoint = selectedPoint ?? user;

  const focusPlace = (place: PlaceSummary) => {
    setSelection({ kind: 'place', place });
    map.current?.flyTo(place.point);
  };

  const locate = () => {
    setNotice('Finding you…');
    locateThen(
      (lat, lon) => {
        const here = { lat, lon };
        setUser(here);
        setNotice(undefined);
        setSelection({ kind: 'point', point: here, label: 'You are here' });
        map.current?.flyTo(here, 14);
      },
      (message) => setNotice(message),
    );
  };

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase();
    return (words === '' ? ranked : ranked.filter((place) => place.name.toLowerCase().includes(words))).slice(0, 8);
  }, [ranked, query]);

  const replayName = date === undefined ? undefined : stormName(date);
  const frameLabel = frame === undefined || snapshot === undefined ? undefined : formatHour(snapshot.windowStarts[frame] ?? '');

  return (
    <div className="map-screen">
      <FloodMap
        places={places}
        {...(frame === undefined ? {} : { frame })}
        {...(selectedPoint === undefined ? {} : { selected: selectedPoint })}
        {...(user === undefined ? {} : { user })}
        region={region}
        regionNonce={regionNonce}
        dark={dark}
        onSelectPlace={focusPlace}
        onPickPoint={(point) => {
          const near = places.find((place) => same(place.point, point));
          setSelection(near === undefined ? { kind: 'point', point, label: 'This spot' } : { kind: 'place', place: near });
        }}
        onAnchor={setAnchor}
        onReady={(created) => {
          map.current = created;
        }}
        threeD={threeD}
        {...(focusPoint === undefined ? {} : { focus: focusPoint })}
        {...(waterLevel === undefined ? {} : { waterLevel })}
        onWater={(info) => {
          setWater(info);
          // Start the slider where water first reaches the spot, or a little above the lowest ground.
          setWaterLevel(info === undefined ? undefined : Number.isFinite(info.reachesHere) ? Math.ceil(info.reachesHere) : info.lowest + 2);
        }}
      />

      {threeD && <WaterRail water={water} level={waterLevel} onLevel={setWaterLevel} />}

      <div className="map-top">
        <button type="button" className="map-pill" onClick={() => setPanel('search')} aria-label="Search for a place">
          <MapPinIcon weight="bold" />
          <span>{REGIONS[region].label}</span>
          <CaretDownIcon weight="bold" />
        </button>
        <div className="map-top-actions">
          <button type="button" className="round-button round-float" onClick={() => setPanel('search')} aria-label="Search (/)" title="Search (/)">
            <MagnifyingGlassIcon weight="bold" />
          </button>
          <button type="button" className="round-button round-float" onClick={locate} aria-label="Where am I" title="Where am I">
            <LocateIcon weight="bold" />
          </button>
          <button
            type="button"
            className={threeD ? 'round-button round-float round-active' : 'round-button round-float'}
            onClick={() => setThreeD((on) => !on)}
            aria-pressed={threeD}
            aria-label={threeD ? 'Back to the flat map' : 'Show in 3D with water'}
            title={threeD ? 'Flat map' : '3D with water'}
          >
            <CubeIcon weight="bold" />
          </button>
          <button type="button" className="round-button round-float" onClick={() => setPanel('layers')} aria-label="Time and layers" title="Time and layers">
            <FilterIcon weight="bold" />
          </button>
        </div>
      </div>

      <div className="map-status">
        {replayName !== undefined && (
          <a className="status-chip status-replay" href="#/replay">
            <ClockCounterClockwiseIcon weight="bold" /> Replay · {replayName} <CloseIcon weight="bold" />
          </a>
        )}
        {snapshot !== undefined && (
          <div className="status-chip status-counts" aria-label="Places at each level">
            {LEVELS.map((level) => (
              <span key={level} title={level}>
                <i style={{ background: LEVEL[level].colour }} /> {counts[level]}
              </span>
            ))}
          </div>
        )}
        {frameLabel !== undefined && (
          <button type="button" className="status-chip" onClick={() => (setFrame(undefined), setPlaying(false))}>
            <CloudRainIcon weight="bold" /> {frameLabel} <CloseIcon weight="bold" />
          </button>
        )}
        {notice !== undefined && <span className="status-chip status-notice">{notice}</span>}
      </div>

      {selection !== undefined && anchor !== undefined && (
        <PlaceCard
          selection={selection}
          frame={frame}
          anchor={anchor}
          {...(date === undefined ? {} : { date })}
          threeD={threeD}
          onThreeD={() => setThreeD(true)}
          onClose={() => setSelection(undefined)}
        />
      )}

      <section className="map-carousel" aria-label="Places, most at risk first">
        {error !== undefined && (
          <div className="carousel-card carousel-message">
            <Mascot mood="dizzy" size={64} />
            <div>
              <strong>{error.includes('not been built') ? 'The city map is being prepared' : 'The map could not load'}</strong>
              <p>{error.includes('not been built') ? 'The first assessment of every locality takes a minute. Try again shortly.' : error}</p>
              <button type="button" className="button button-solid button-small" onClick={load}>
                Try again
              </button>
            </div>
          </div>
        )}
        {snapshot === undefined && error === undefined && (
          <div className="carousel-card carousel-message">
            <Mascot mood="watch" size={64} />
            <div>
              <strong>Reading the forecast…</strong>
              <p>Every locality, the next 48 hours.</p>
            </div>
          </div>
        )}
        {ranked.map((place) => {
          const level = levelAt(place, frame);
          const active = selection?.kind === 'place' && same(selection.place.point, place.point);
          return (
            <button key={place.name} type="button" className={['carousel-card', active ? 'active' : ''].join(' ').trim()} onClick={() => focusPlace(place)}>
              <span className="carousel-art" style={{ background: `color-mix(in oklab, ${LEVEL[level].colour} 22%, white)` }}>
                <Mascot mood={LEVEL[level].mood} size={56} />
              </span>
              <span className="carousel-copy">
                <strong>{place.name}</strong>
                <span className="carousel-line">
                  <LevelChip level={level} />
                </span>
                <span className="carousel-meta">
                  <CloudRainIcon /> {place.worst24hMm} mm in 24 h
                  {place.chanceHigh48h !== undefined && ` · ${String(Math.round(place.chanceHigh48h * 100))}% HIGH`}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {panel === 'search' && (
        <div className="sheet-backdrop" onClick={() => setPanel(undefined)} role="presentation">
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Search" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-grip" aria-hidden="true" />
            <div className="sheet-head">
              <h2>Find a place</h2>
              <button type="button" className="round-button" onClick={() => setPanel(undefined)} aria-label="Close">
                <CloseIcon weight="bold" />
              </button>
            </div>
            <div className="segmented" role="group" aria-label="Region">
              {(['CHENNAI', 'INDIA'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className={region === option ? 'active' : ''}
                  onClick={() => {
                    setRegion(option);
                    setRegionNonce((value) => value + 1);
                  }}
                >
                  {REGIONS[option].label}
                </button>
              ))}
            </div>
            <label className="search-field">
              <MagnifyingGlassIcon weight="bold" />
              <input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter the places on the map" />
            </label>
            <ul className="search-results">
              {matches.map((place) => (
                <li key={place.name}>
                  <button
                    type="button"
                    onClick={() => {
                      setPanel(undefined);
                      focusPlace(place);
                    }}
                  >
                    <LevelChip level={levelAt(place, frame)} />
                    <strong>{place.name}</strong>
                    <span className="muted">{place.worst24hMm} mm</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="sheet-divider">Any street or town in India</div>
            <Finder {...(date === undefined ? {} : { date })} />
          </div>
        </div>
      )}

      {panel === 'layers' && (
        <div className="sheet-backdrop" onClick={() => setPanel(undefined)} role="presentation">
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Time and layers" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-grip" aria-hidden="true" />
            <div className="sheet-head">
              <h2>Next 48 hours</h2>
              <button type="button" className="round-button" onClick={() => setPanel(undefined)} aria-label="Close">
                <CloseIcon weight="bold" />
              </button>
            </div>
            <p className="muted">Each place shows its worst level. Pick a six-hour window, or play them through.</p>
            <div className="frame-row">
              <button type="button" className="button button-solid" onClick={() => setPlaying(!playing)} disabled={frames === 0}>
                {playing ? <PauseIcon weight="bold" /> : <PlayIcon weight="bold" />} {playing ? 'Pause' : 'Play'}
              </button>
              <button type="button" className={['chip', frame === undefined ? 'active' : ''].join(' ').trim()} onClick={() => (setFrame(undefined), setPlaying(false))}>
                Worst
              </button>
              {(snapshot?.windowStarts ?? []).map((start, index) => (
                <button key={start} type="button" className={['chip', frame === index ? 'active' : ''].join(' ').trim()} onClick={() => (setFrame(index), setPlaying(false))}>
                  {formatHour(start).replace(/^\w+ /, '')}
                </button>
              ))}
            </div>
            <div className="legend">
              {LEVELS.map((level) => (
                <span key={level}>
                  <LevelChip level={level} /> {LEGEND[level]}
                </span>
              ))}
            </div>
            <a className="button button-outline" href="#/replay">
              <ClockCounterClockwiseIcon weight="bold" /> Replay a past storm
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

const LEGEND: Record<Level, string> = {
  SEVERE: 'Flooding likely; move people and vehicles now',
  HIGH: 'Flooding possible; prepare to move',
  WATCH: 'Heavy rain; keep an eye on it',
  LOW: 'Nothing expected',
};

/** The card that points at the place picked, like a speech bubble from its pin. */
function PlaceCard({
  selection,
  frame,
  anchor,
  date,
  threeD,
  onThreeD,
  onClose,
}: {
  selection: Selection;
  frame: number | undefined;
  anchor: { x: number; y: number };
  date?: string;
  threeD: boolean;
  onThreeD: () => void;
  onClose: () => void;
}) {
  const threeDButton = threeD ? null : (
    <button type="button" className="button button-outline" onClick={onThreeD}>
      <CubeIcon weight="bold" /> 3D street
    </button>
  );
  const point = selection.kind === 'place' ? selection.place.point : selection.point;
  // Above its pin like a speech bubble; below it when the pin is near the top of the screen.
  const width = Math.min(340, window.innerWidth - 32);
  const left = Math.min(Math.max(16, anchor.x - width / 2), window.innerWidth - width - 16);
  const below = anchor.y < 360;
  const style = { left: `${String(left)}px`, top: `${String(anchor.y)}px`, width: `${String(width)}px` };
  const tip = { left: `${String(Math.min(Math.max(anchor.x - left, 24), width - 24))}px` };
  const cardClass = ['place-card', below ? 'place-card-below' : ''].join(' ').trim();
  if (selection.kind === 'point') {
    return (
      <div className={cardClass} style={style} role="dialog" aria-label={selection.label}>
        <div className="place-card-body">
          <span className="place-card-art place-card-art-pick">
            <Mascot mood="look_left" size={64} />
          </span>
          <div className="place-card-copy">
            <strong>{selection.label}</strong>
            <span className="muted">
              {point.lat.toFixed(4)}, {point.lon.toFixed(4)}
            </span>
            <span className="muted">See the next 48 hours here, and why.</span>
          </div>
          <button type="button" className="round-button card-close" onClick={onClose} aria-label="Close">
            <CloseIcon weight="bold" />
          </button>
        </div>
        <div className="place-card-actions">
          {threeDButton}
          <a className="button button-solid" href={placeLink(point.lat, point.lon, date)}>
            Check this spot <ArrowRightIcon weight="bold" />
          </a>
        </div>
        <span className="place-card-tip" style={tip} />
      </div>
    );
  }
  const { place } = selection;
  const level = levelAt(place, frame);
  return (
    <div className={cardClass} style={style} role="dialog" aria-label={place.name}>
      <div className="place-card-body">
        <span className="place-card-art" style={{ background: `color-mix(in oklab, ${LEVEL[level].colour} 24%, white)` }}>
          <Mascot mood={LEVEL[level].mood} size={64} />
        </span>
        <div className="place-card-copy">
          <strong>{place.name}</strong>
          <LevelChip level={level} />
          <span className="muted">
            <CloudRainIcon /> Up to {place.worst24hMm} mm in 24 h
          </span>
          {place.factors.length > 0 && (
            <span className="muted">
              <WarningIcon /> {place.factors.slice(0, 2).join(' · ')}
            </span>
          )}
        </div>
        <button type="button" className="round-button card-close" onClick={onClose} aria-label="Close">
          <CloseIcon weight="bold" />
        </button>
      </div>
      <MiniTimeline timeline={place.timeline} frame={frame} />
      <div className="place-card-actions">
        {threeDButton}
        <a className="button button-solid" href={placeLink(place.point.lat, place.point.lon, date)}>
          Full outlook <ArrowRightIcon weight="bold" />
        </a>
      </div>
      <span className="place-card-tip" style={tip} />
    </div>
  );
}

/**
 * The water level for the 3D view: a vertical slider on the right edge, in metres above
 * sea level. Raising it floods, from mapped rivers, lakes and the sea, every low cell those
 * waters can reach without crossing higher ground.
 */
function WaterRail({ water, level, onLevel }: { water: WaterInfo | undefined; level: number | undefined; onLevel: (value: number) => void }) {
  if (water === undefined || level === undefined) {
    return (
      <aside className="water-rail water-rail-loading" aria-live="polite">
        <span>Reading the ground…</span>
      </aside>
    );
  }
  const min = water.lowest;
  const max = water.lowest + 25;
  const depth = level - water.here;
  const here = Number.isFinite(water.reachesHere) && water.reachesHere >= min && water.reachesHere <= max ? water.reachesHere : undefined;
  return (
    <aside className="water-rail" aria-label="Water level">
      <span className="water-rail-title">Water</span>
      <WaterSlider min={min} max={max} step={0.5} value={level} mark={here} onChange={onLevel} />
      <span className="water-rail-scale">{min} m</span>
      <p className="water-rail-note">
        {Number.isFinite(water.reachesHere) ? `Water first reaches this spot at ${water.reachesHere.toFixed(1)} m.` : 'No mapped water reaches this spot in this range.'}
        {depth > 0 ? ` About ${depth.toFixed(1)} m deep here.` : ' Dry here.'}
      </p>
    </aside>
  );
}

/**
 * A vertical slider drawn as a column of water: drag anywhere on it, or use the arrow keys,
 * Page Up/Down, Home and End. The level the water first reaches this spot is marked.
 */
function WaterSlider({ min, max, step, value, mark, onChange }: { min: number; max: number; step: number; value: number; mark: number | undefined; onChange: (value: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const share = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const fromPointer = (clientY: number) => {
    const box = track.current?.getBoundingClientRect();
    if (box === undefined || box.height === 0) return;
    onChange(snap(max - ((clientY - box.top) / box.height) * (max - min)));
  };
  const onKey = (event: React.KeyboardEvent) => {
    const big = (max - min) / 10;
    const next: Record<string, number> = { ArrowUp: value + step, ArrowRight: value + step, ArrowDown: value - step, ArrowLeft: value - step, PageUp: value + big, PageDown: value - big, Home: min, End: max };
    if (!(event.key in next)) return;
    event.preventDefault();
    onChange(snap(next[event.key] ?? value));
  };
  const level = share(value) * 100;
  return (
    <div
      ref={track}
      className="water-slider"
      role="slider"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Water level, metres above sea level"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value.toFixed(1)} metres above sea level`}
      onKeyDown={onKey}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event.clientY);
      }}
    >
      <div className="water-slider-fill" style={{ height: `${level}%` }}>
        <span className="water-slider-wave" />
      </div>
      {mark !== undefined && <span className="water-slider-mark" style={{ bottom: `${share(mark) * 100}%` }} title={`Reaches this spot at ${mark.toFixed(1)} m`} />}
      <span className="water-slider-thumb" style={{ bottom: `${level}%` }}>
        {value.toFixed(1)} m
      </span>
    </div>
  );
}

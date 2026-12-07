import { useCallback, useEffect, useMemo, useState } from 'react';
import { distanceMetres } from '../../../engine/src/core/geo.ts';
import type { Point } from '../../../engine/src/core/types.ts';
import { TeamMap } from '../components/TeamMap.tsx';
import { ArrowUpRightIcon, CheckIcon, LocateIcon, NavigationArrowIcon, PhoneIcon, WifiSlashIcon } from '../icons.tsx';
import { decodeJob, priorityLabel, stopSummary, type TeamJob, type TeamStop } from '../team-link.ts';
import { useTeamRoute, type TeamRoute } from '../team-route.ts';

/**
 * What a rescue team sees when it opens the link the ward shared. Everything here comes
 * from the link, and the phone's GPS works without a network, so once Vellam has been opened
 * on the phone the page needs no connection: distances, directions and the list all work.
 * Status updates go to the server when there is a network and wait on the phone when not.
 */

const PENDING = 'vellam-team-pending';

interface Pending {
  readonly api: string;
  readonly token: string;
  readonly id: string;
  readonly status: 'EN_ROUTE' | 'RESCUED';
}

function readPending(): Pending[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Pending[]) : [];
  } catch {
    return [];
  }
}

function writePending(list: readonly Pending[]): void {
  try {
    localStorage.setItem(PENDING, JSON.stringify(list));
  } catch {
    // Storage blocked: the update is lost if the network is down, and the team can press again.
  }
}

async function send(update: Pending): Promise<boolean> {
  try {
    const response = await fetch(`${update.api}/sos/${encodeURIComponent(update.id)}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-team-token': update.token },
      body: JSON.stringify({ status: update.status }),
    });
    // A refusal will not change by retrying; only a failed connection or a server error is kept.
    return response.ok || (response.status >= 400 && response.status < 500);
  } catch {
    return false;
  }
}

async function flush(): Promise<number> {
  const left: Pending[] = [];
  for (const update of readPending()) if (!(await send(update))) left.push(update);
  writePending(left);
  return left.length;
}

/** Compass bearing in degrees from one point to another. */
function bearing(from: Point, to: Point): number {
  const rad = Math.PI / 180;
  const y = Math.sin((to.lon - from.lon) * rad) * Math.cos(to.lat * rad);
  const x = Math.cos(from.lat * rad) * Math.sin(to.lat * rad) - Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos((to.lon - from.lon) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

const NO_STOPS: readonly TeamStop[] = [];

function routeText(route: TeamRoute): string {
  const distance = distanceText(route.metres);
  if (route.kind === 'straight') return `${distance} in straight lines: no road route yet`;
  return `${distance} by the shortest streets${route.kind === 'saved' ? ' (saved route)' : ''}`;
}

function distanceText(metres: number): string {
  return metres < 1000 ? `${String(Math.round(metres / 10) * 10)} m` : `${(metres / 1000).toFixed(1)} km`;
}

/** The team and its stops drawn around the team's own position: a radar that needs no map tiles. */
function Radar({ me, stops }: { me: Point; stops: readonly TeamStop[] }) {
  const far = Math.max(500, ...stops.map((stop) => distanceMetres(me, stop)));
  const size = 220;
  const centre = size / 2;
  return (
    <svg className="team-radar" viewBox={`0 0 ${String(size)} ${String(size)}`} role="img" aria-label="Stops around you">
      {[1, 0.66, 0.33].map((ring) => (
        <circle key={ring} cx={centre} cy={centre} r={(centre - 12) * ring} fill="none" stroke="currentColor" strokeOpacity={0.18} />
      ))}
      <line x1={centre} y1={6} x2={centre} y2={size - 6} stroke="currentColor" strokeOpacity={0.12} />
      <line x1={6} y1={centre} x2={size - 6} y2={centre} stroke="currentColor" strokeOpacity={0.12} />
      <text x={centre + 4} y={16} fontSize={10} fill="currentColor" opacity={0.6}>
        N
      </text>
      <rect x={centre - 5} y={centre - 5} width={10} height={10} fill="currentColor" />
      {stops.map((stop, index) => {
        const angle = (bearing(me, stop) * Math.PI) / 180;
        const r = (distanceMetres(me, stop) / far) * (centre - 16);
        const x = centre + Math.sin(angle) * r;
        const y = centre - Math.cos(angle) * r;
        return (
          <g key={stop.id}>
            <rect x={x - 9} y={y - 9} width={18} height={18} className={`team-dot team-${stop.priority.toLowerCase()}`} />
            <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">
              {index + 1}
            </text>
          </g>
        );
      })}
      <text x={size - 6} y={size - 6} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.6}>
        edge {distanceText(far)}
      </text>
    </svg>
  );
}

export function TeamView({ code }: { code: string }) {
  const job: TeamJob | undefined = useMemo(() => decodeJob(code), [code]);
  const [me, setMe] = useState<Point>();
  const [gpsError, setGpsError] = useState<string>();
  const [done, setDone] = useState<Record<string, Pending['status']>>({});
  const [waiting, setWaiting] = useState(() => readPending().length);
  const [online, setOnline] = useState(() => navigator.onLine);
  // The street map needs a network for its tiles; the radar needs nothing.
  const [view, setView] = useState<'map' | 'radar'>(() => (navigator.onLine ? 'map' : 'radar'));
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('This phone cannot share its location.');
      return;
    }
    const watch = navigator.geolocation.watchPosition(
      (position) => setMe({ lat: position.coords.latitude, lon: position.coords.longitude }),
      () => setGpsError('Allow location to see distance and direction to each stop.'),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, []);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      void flush().then(setWaiting);
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    void flush().then(setWaiting);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const report = useCallback(
    (stop: TeamStop, status: Pending['status']) => {
      if (job === undefined) return;
      setDone((current) => ({ ...current, [stop.id]: status }));
      writePending([...readPending().filter((item) => !(item.id === stop.id && item.token === job.token)), { api: job.api, token: job.token, id: stop.id, status }]);
      void flush().then(setWaiting);
    },
    [job],
  );

  const rescued = useMemo(() => new Set(Object.entries(done).filter(([, status]) => status === 'RESCUED').map(([id]) => id)), [done]);
  const route = useTeamRoute(me, job?.stops ?? NO_STOPS, rescued, online);

  if (job === undefined) {
    return (
      <div className="team-page">
        <header className="team-bar">
          <strong>VELLAM · RESCUE TEAM</strong>
        </header>
        <main className="team-main">
          <p className="team-error">This link is incomplete. Ask the ward officer to send it again.</p>
        </main>
      </div>
    );
  }

  const people = job.stops.reduce((sum, stop) => sum + stop.people, 0);
  return (
    <div className="team-page">
      <header className="team-bar">
        <strong>VELLAM · RESCUE TEAM</strong>
        <span className={online ? 'team-net' : 'team-net team-net-off'}>
          {online ? 'Online' : (
            <>
              <WifiSlashIcon weight="bold" /> Offline: this page still works
            </>
          )}
        </span>
      </header>
      <main className="team-main">
        <section className="team-summary">
          <div>
            <span className="team-label">Team</span>
            <h1>{job.team}</h1>
            <span className="team-label">Assigned {new Date(job.assignedAt).toLocaleString()}</span>
          </div>
          <dl>
            <div>
              <dt>Stops</dt>
              <dd>{job.stops.length}</dd>
            </div>
            <div>
              <dt>People</dt>
              <dd>{people}</dd>
            </div>
            <div>
              <dt>Updates waiting</dt>
              <dd>{waiting}</dd>
            </div>
          </dl>
        </section>

        <section className="team-route">
          <div className="team-route-head">
            <div className="team-switch" role="group" aria-label="Show the stops as">
              <button type="button" className={view === 'map' ? 'team-switch-on' : ''} aria-pressed={view === 'map'} onClick={() => setView('map')} disabled={mapFailed}>
                Map
              </button>
              <button type="button" className={view === 'radar' ? 'team-switch-on' : ''} aria-pressed={view === 'radar'} onClick={() => setView('radar')}>
                Radar
              </button>
            </div>
            <span className="team-label">
              {me === undefined ? (
                <>
                  <LocateIcon weight="bold" /> {gpsError ?? 'Finding your position…'}
                </>
              ) : (
                <>{routeText(route)}</>
              )}
            </span>
          </div>
          {view === 'map' && !mapFailed ? (
            <TeamMap
              me={me}
              stops={job.stops}
              rescued={rescued}
              route={route}
              onFail={() => {
                setMapFailed(true);
                setView('radar');
              }}
            />
          ) : (
            <div className="team-radar-wrap">
              {me === undefined ? <p className="team-label">The radar needs your position.</p> : <Radar me={me} stops={job.stops} />}
              {mapFailed && <p className="team-label">The street map needs a network. The radar and the list work without one.</p>}
            </div>
          )}
        </section>

        <ol className="team-stops">
          {job.stops.map((stop, index) => {
            const away = me === undefined ? undefined : distanceMetres(me, stop);
            const direction = me === undefined ? undefined : bearing(me, stop);
            const state = done[stop.id];
            return (
              <li key={stop.id} className={state === 'RESCUED' ? 'team-stop team-stop-done' : 'team-stop'}>
                <div className="team-stop-head">
                  <span className={`team-badge team-${stop.priority.toLowerCase()}`}>{index + 1}</span>
                  <div>
                    <strong>
                      {stop.priority} · {priorityLabel(stop.priority)}
                    </strong>
                    <span>{stopSummary(stop).replace(/^P\d /, '')}</span>
                  </div>
                  {away !== undefined && direction !== undefined && (
                    <span className="team-distance">
                      <NavigationArrowIcon weight="bold" style={{ transform: `rotate(${String(direction - 45)}deg)` }} />
                      {distanceText(away)}
                    </span>
                  )}
                </div>
                <code className="team-coords">
                  {stop.lat.toFixed(5)}, {stop.lon.toFixed(5)}
                </code>
                <div className="team-actions">
                  <a className="team-button team-button-solid" href={`geo:${String(stop.lat)},${String(stop.lon)}?q=${String(stop.lat)},${String(stop.lon)}(Vellam stop ${String(index + 1)})`}>
                    <NavigationArrowIcon weight="bold" /> Navigate
                  </a>
                  <a className="team-button" href={`https://www.google.com/maps/dir/?api=1&destination=${String(stop.lat)},${String(stop.lon)}`} target="_blank" rel="noreferrer">
                    <ArrowUpRightIcon weight="bold" /> Google Maps
                  </a>
                  {stop.contact !== undefined && (
                    <a className="team-button" href={`tel:${stop.contact}`}>
                      <PhoneIcon weight="bold" /> Call
                    </a>
                  )}
                  <button type="button" className="team-button" disabled={state !== undefined} onClick={() => report(stop, 'EN_ROUTE')}>
                    {state === 'EN_ROUTE' ? 'On the way ✓' : 'On the way'}
                  </button>
                  <button type="button" className="team-button team-button-done" disabled={state === 'RESCUED'} onClick={() => report(stop, 'RESCUED')}>
                    <CheckIcon weight="bold" /> {state === 'RESCUED' ? 'Rescued' : 'Mark rescued'}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="team-footnote">
          The locations are inside this link, and your phone's GPS needs no network: once Vellam has been opened on this phone, this page works offline. Updates you make offline are sent when the
          network returns.
        </p>
      </main>
    </div>
  );
}

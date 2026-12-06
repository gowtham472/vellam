import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { GatewayList, Point } from '../../../engine/src/core/types.ts';
import type { SosQueue } from '../../../engine/src/core/triage.ts';
import type { WardView as WardData } from '../../../engine/src/features/ward.ts';
import { api } from '../api.ts';
import { placeLink } from '../App.tsx';
import { Dispatch, Teams } from '../components/Dispatch.tsx';
import { RescueQueue } from '../components/RescueQueue.tsx';
import { ArrowClockwiseIcon, CrosshairIcon, KeyIcon } from '../icons.tsx';
import { useText } from '../i18n.ts';
import { LEVEL } from '../level.ts';

type WardTab = 'dispatch' | 'queue' | 'teams' | 'mesh' | 'risk' | 'reports' | 'checkins' | 'desilt';

/** One job per tab. Dispatch first: assigning teams is where lives are. */
const WARD_TABS: readonly { id: WardTab; label: string }[] = [
  { id: 'dispatch', label: 'Dispatch' },
  { id: 'queue', label: 'Requests' },
  { id: 'teams', label: 'Teams' },
  { id: 'mesh', label: 'Mesh' },
  { id: 'risk', label: 'At risk' },
  { id: 'reports', label: 'Reports' },
  { id: 'checkins', label: 'Check-ins' },
  { id: 'desilt', label: 'Desilting' },
];

/** Central Chennai, where the console opens until the officer picks their own zone. */
const CHENNAI: Point = { lat: 13.0827, lon: 80.2707 };
const RADII = [2000, 4000, 6000] as const;
const KEY_STORE = 'vellam-ward-key';
const REFRESH_MS = 15_000;

function storedKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORE) ?? '';
  } catch {
    return '';
  }
}

function keepKey(key: string | undefined): void {
  try {
    if (key === undefined) sessionStorage.removeItem(KEY_STORE);
    else sessionStorage.setItem(KEY_STORE, key);
  } catch {
    // The key is asked for again next time.
  }
}

function since(iso: string): string {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return minutes < 60 ? `${String(minutes)} min ago` : minutes < 2880 ? `${String(Math.round(minutes / 60))} h ago` : `${String(Math.round(minutes / 1440))} days ago`;
}

function percent(chance: number | undefined): string {
  return chance === undefined ? '–' : `${String(Math.round(chance * 100))}%`;
}

function mapLink(point: Point): string {
  return `https://www.openstreetmap.org/?mlat=${String(point.lat)}&mlon=${String(point.lon)}#map=17/${String(point.lat)}/${String(point.lon)}`;
}

const DEPTH_WORD = { NONE: 'No water', ANKLE: 'Ankle deep', KNEE: 'Knee deep', WAIST: 'Waist deep' } as const;

/** The sign-in screen: the only thing a visitor without the ward key sees. */
function SignIn({ busy, error, onSignIn }: { busy: boolean; error: string | undefined; onSignIn: (key: string) => void }) {
  const [key, setKey] = useState(storedKey);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (key.trim() !== '') onSignIn(key.trim());
  };
  return (
    <div className="rs-signin">
      <form className="rs-signin-card" onSubmit={submit}>
        <span className="rs-kicker">Vellam · Responder</span>
        <h1>Ward and rescue console</h1>
        <p>Rescue requests, team dispatch and ward risk. For ward staff and rescue coordinators; ask your ward office for the access key.</p>
        <label>
          <span>
            <KeyIcon weight="bold" /> Ward access key
          </span>
          <input type="password" autoComplete="current-password" required value={key} onChange={(event) => setKey(event.target.value)} autoFocus />
        </label>
        {error !== undefined && <p className="rs-error">{error}</p>}
        <button type="submit" className="rs-button rs-button-solid rs-button-wide" disabled={busy || key.trim() === ''}>
          {busy ? 'Checking…' : 'Sign in'}
        </button>
        <p className="rs-note">The key stays in this browser tab only and is sent in a header, never in the address.</p>
      </form>
    </div>
  );
}

/**
 * The ward officer and rescue coordinator console. A sign-in screen first; once the key is
 * accepted it is gone, and the console shows the figures that matter, then one tab per job.
 */
export function WardView() {
  const { t, levelName } = useText();
  const [key, setKey] = useState<string>();
  const [centre, setCentre] = useState<Point>(CHENNAI);
  const [centreText, setCentreText] = useState(`${String(CHENNAI.lat)}, ${String(CHENNAI.lon)}`);
  const [radius, setRadius] = useState<number>(4000);
  const [data, setData] = useState<WardData>();
  const [queue, setQueue] = useState<SosQueue>();
  const [gateways, setGateways] = useState<GatewayList>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<WardTab>('dispatch');

  const load = useCallback((withKey: string, at: Point, metres: number) => {
    setLoading(true);
    setError(undefined);
    api
      .ward(at, metres, withKey)
      .then(
        (result) => {
          keepKey(withKey);
          setKey(withKey);
          setData(result);
        },
        (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)),
      )
      .finally(() => setLoading(false));
  }, []);

  // Signs straight in when this tab already holds a key.
  useEffect(() => {
    const kept = storedKey();
    if (kept !== '') load(kept, CHENNAI, 4000);
  }, [load]);

  // The figures across the top refresh on their own.
  useEffect(() => {
    if (key === undefined) return;
    const refresh = () => {
      api.sosQueue(centre, 30_000, key).then(setQueue, () => undefined);
      api.gateways(key).then(setGateways, () => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [key, centre]);

  const signOut = () => {
    keepKey(undefined);
    setKey(undefined);
    setData(undefined);
    setQueue(undefined);
  };

  const locate = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const here = { lat: Math.round(position.coords.latitude * 1e5) / 1e5, lon: Math.round(position.coords.longitude * 1e5) / 1e5 };
        setCentre(here);
        setCentreText(`${String(here.lat)}, ${String(here.lon)}`);
        if (key !== undefined) load(key, here, radius);
      },
      () => setError(t('locationDenied')),
    );
  };

  if (key === undefined || data === undefined) return <SignIn busy={loading} error={error} onSignIn={(value) => load(value, centre, radius)} />;

  const waiting = queue?.requests.filter((request) => request.team === undefined) ?? [];
  const teamsOut = new Set(queue?.requests.flatMap((request) => (request.team === undefined ? [] : [request.team.token])) ?? []).size;
  const online = gateways?.gateways.filter((gateway) => gateway.online).length ?? 0;

  return (
    <div className="rs-console">
      <div className="rs-toolbar">
        <label>
          <span>Zone centre</span>
          <input
            inputMode="decimal"
            value={centreText}
            onChange={(event) => {
              setCentreText(event.target.value);
              const [lat, lon] = event.target.value.split(',').map((part) => Number(part.trim()));
              if (lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) setCentre({ lat, lon });
            }}
          />
        </label>
        <label>
          <span>Radius</span>
          <select value={radius} onChange={(event) => setRadius(Number(event.target.value))}>
            {RADII.map((metres) => (
              <option key={metres} value={metres}>
                {metres / 1000} km
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="rs-button" onClick={locate}>
          <CrosshairIcon weight="bold" /> My location
        </button>
        <button type="button" className="rs-button" onClick={() => load(key, centre, radius)} disabled={loading}>
          <ArrowClockwiseIcon weight="bold" /> Refresh
        </button>
        <span className="rs-spacer" />
        <button type="button" className="rs-button" onClick={signOut}>
          Sign out
        </button>
      </div>

      <section className="rs-kpis" aria-label="Now">
        <div className="rs-kpi rs-kpi-featured">
          <span>Waiting for a team</span>
          <strong>{waiting.length}</strong>
          <small>{waiting.reduce((sum, request) => sum + request.facts.people, 0)} people</small>
        </div>
        <div className="rs-kpi">
          <span>P1 waiting</span>
          <strong>{waiting.filter((request) => request.triage.priority === 'P1').length}</strong>
          <small>life-threatening</small>
        </div>
        <div className="rs-kpi">
          <span>Teams in the field</span>
          <strong>{teamsOut}</strong>
          <small>{queue?.requests.filter((request) => request.status === 'EN_ROUTE').length ?? 0} requests on the way</small>
        </div>
        <div className="rs-kpi">
          <span>Mesh gateways online</span>
          <strong>
            {online}
            <em>/{gateways?.gateways.length ?? 0}</em>
          </strong>
          <small>LoRa radio coverage</small>
        </div>
      </section>

      <nav className="rs-tabs" role="tablist" aria-label="Console">
        {WARD_TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      {error !== undefined && <p className="rs-error">{error}</p>}

      <div className="ward-grid rs-body" data-tab={tab}>
        {tab === 'dispatch' && <Dispatch wardKey={key} />}
        {tab === 'teams' && <Teams wardKey={key} />}
        <RescueQueue wardKey={key} centre={centre} />

        <section className="rs-panel" data-panel="risk">
          <div className="rs-panel-head">
            <div>
              <h2>{t('wardAtRisk')}</h2>
              {data.snapshotFrom !== undefined && <p>Forecast from {data.snapshotFrom.replace('T', ' ')}</p>}
            </div>
          </div>
          {data.atRisk.length === 0 ? (
            <p className="rs-empty">{t('wardNoRisk')}</p>
          ) : (
            <table className="rs-table">
              <thead>
                <tr>
                  <th>Place</th>
                  <th>{t('chanceRow')} (12 h)</th>
                  <th>{t('next48')}</th>
                  <th>mm / 24 h</th>
                </tr>
              </thead>
              <tbody>
                {data.atRisk.map((place) => (
                  <tr key={place.name}>
                    <td>
                      <a href={placeLink(place.point.lat, place.point.lon)}>{place.name}</a>
                    </td>
                    <td>{percent(place.chanceHigh12h)}</td>
                    <td>
                      <span className="rs-level" style={{ borderColor: LEVEL[place.level].colour, color: LEVEL[place.level].colour }}>
                        {levelName(place.level)}
                      </span>
                    </td>
                    <td>{place.worst24hMm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rs-panel" data-panel="reports">
          <div className="rs-panel-head">
            <div>
              <h2>{t('wardReports')}</h2>
            </div>
          </div>
          {data.clusters.length === 0 ? (
            <p className="rs-empty">{t('wardNoReports')}</p>
          ) : (
            <table className="rs-table">
              <thead>
                <tr>
                  <th>Deepest</th>
                  <th>Reports</th>
                  <th>Latest</th>
                  <th>Where</th>
                </tr>
              </thead>
              <tbody>
                {data.clusters.map((cluster) => (
                  <tr key={`${String(cluster.point.lat)},${String(cluster.point.lon)}`}>
                    <td>{DEPTH_WORD[cluster.deepest]}</td>
                    <td>
                      {cluster.reports}
                      {cluster.photosShowingWater > 0 ? ` (${String(cluster.photosShowingWater)} with photo)` : ''}
                    </td>
                    <td>{since(cluster.latest)}</td>
                    <td>
                      <a href={mapLink(cluster.point)} target="_blank" rel="noreferrer">
                        {cluster.point.lat.toFixed(4)}, {cluster.point.lon.toFixed(4)}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rs-panel" data-panel="checkins">
          <div className="rs-panel-head">
            <div>
              <h2>{t('wardCheckIns')}</h2>
              <p>
                {data.checkInsIdle} {t('wardWaiting')}.
              </p>
            </div>
          </div>
          {data.checkIns.length === 0 ? (
            <p className="rs-empty">{t('wardNoCheckIns')}</p>
          ) : (
            <table className="rs-table">
              <thead>
                <tr>
                  <th>State</th>
                  <th>Since</th>
                  <th>Where</th>
                </tr>
              </thead>
              <tbody>
                {data.checkIns.map((checkIn) => (
                  <tr key={checkIn.id} className={checkIn.state === 'ESCALATED' ? 'rs-row-urgent' : ''}>
                    <td>{checkIn.state === 'ESCALATED' ? 'Not answered' : checkIn.state === 'PROMPTED' ? 'Volunteer asked' : 'Confirmed safe'}</td>
                    <td>{since(checkIn.since)}</td>
                    <td>
                      <a href={mapLink(checkIn.point)} target="_blank" rel="noreferrer">
                        {checkIn.point.lat.toFixed(4)}, {checkIn.point.lon.toFixed(4)}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rs-panel" data-panel="desilt">
          <div className="rs-panel-head">
            <div>
              <h2>{t('wardDesilt')}</h2>
              <p>{t('wardDesiltIntro')}</p>
            </div>
          </div>
          <table className="rs-table">
            <thead>
              <tr>
                <th>Street</th>
                <th>Why</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {data.desilting.map((street) => (
                <tr key={street.name}>
                  <td>{street.name}</td>
                  <td>{street.reasons.join('; ')}</td>
                  <td>
                    <strong>{street.score}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

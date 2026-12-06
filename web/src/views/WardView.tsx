import { ArrowClockwiseIcon, BroadcastIcon, BroomIcon, CrosshairIcon, DropIcon, HandHeartIcon, KeyIcon, LifebuoyIcon, ShieldCheckIcon, WarningIcon, type Icon } from '../icons.tsx';
import { useState, type FormEvent } from 'react';
import type { WardView as WardData } from '../../../engine/src/features/ward.ts';
import type { Point } from '../../../engine/src/core/types.ts';
import { api } from '../api.ts';
import { placeLink } from '../App.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { RescueQueue } from '../components/RescueQueue.tsx';
import { useText } from '../i18n.ts';
import { LEVEL } from '../level.ts';

type WardTab = 'queue' | 'mesh' | 'risk' | 'reports' | 'checkins' | 'desilt';

/** One job per tab: the rescue queue first, because that is where lives are. */
const WARD_TABS: readonly { id: WardTab; label: string; icon: Icon }[] = [
  { id: 'queue', label: 'Rescue queue', icon: LifebuoyIcon },
  { id: 'mesh', label: 'Mesh gateways', icon: BroadcastIcon },
  { id: 'risk', label: 'At risk', icon: WarningIcon },
  { id: 'reports', label: 'Reports', icon: DropIcon },
  { id: 'checkins', label: 'Check-ins', icon: HandHeartIcon },
  { id: 'desilt', label: 'Desilting', icon: BroomIcon },
];

/** Central Chennai, where the console opens until the officer picks their own zone. */
const CHENNAI: Point = { lat: 13.0827, lon: 80.2707 };
const RADII = [2000, 4000, 6000] as const;
const KEY_STORE = 'vellam-ward-key';

function storedKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORE) ?? '';
  } catch {
    return '';
  }
}

function keepKey(key: string): void {
  try {
    sessionStorage.setItem(KEY_STORE, key);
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

/**
 * The ward officer console. The key is kept for the browser tab only, and sent in a header
 * so it never lands in the address bar, history or server logs.
 */
export function WardView() {
  const { t, levelName } = useText();
  const [key, setKey] = useState(storedKey);
  const [centre, setCentre] = useState<Point>(CHENNAI);
  const [centreText, setCentreText] = useState(`${String(CHENNAI.lat)}, ${String(CHENNAI.lon)}`);
  const [radius, setRadius] = useState<number>(4000);
  const [data, setData] = useState<WardData>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<WardTab>('queue');

  const load = (at: Point, metres: number) => {
    setLoading(true);
    setError(undefined);
    api
      .ward(at, metres, key)
      .then(
        (result) => {
          keepKey(key);
          setData(result);
        },
        (reason: unknown) => {
          setError(reason instanceof Error ? reason.message : String(reason));
        },
      )
      .finally(() => {
        setLoading(false);
      });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    load(centre, radius);
  };

  const locate = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const here = { lat: Math.round(position.coords.latitude * 1e5) / 1e5, lon: Math.round(position.coords.longitude * 1e5) / 1e5 };
        setCentre(here);
        setCentreText(`${String(here.lat)}, ${String(here.lon)}`);
        if (data !== undefined) load(here, radius);
      },
      () => {
        setError(t('locationDenied'));
      },
    );
  };

  return (
    <div className="stack ward">
      <header className="page-head">
        <div>
          <h1>
            <ShieldCheckIcon weight="fill" aria-hidden="true" /> {t('wardTitle')}
          </h1>
          <p className="lead">{t('wardIntro')}</p>
        </div>
      </header>

      <form className={['card', 'ward-controls', data === undefined ? '' : 'ward-controls-open'].join(' ').trim()} onSubmit={submit}>
        <label>
          <span>
            <KeyIcon weight="bold" aria-hidden="true" /> {t('wardKey')}
          </span>
          <input
            type="password"
            required
            autoComplete="off"
            value={key}
            onChange={(event) => {
              setKey(event.target.value);
            }}
          />
        </label>
        <label>
          <span>{t('wardRadius')}</span>
          <select
            value={radius}
            onChange={(event) => {
              setRadius(Number(event.target.value));
            }}
          >
            {RADII.map((metres) => (
              <option key={metres} value={metres}>
                {metres / 1000} km
              </option>
            ))}
          </select>
        </label>
        <div className="ward-centre">
          <label>
            <span>{t('wardCentre')}</span>
            <input
              inputMode="decimal"
              value={centreText}
              onChange={(event) => {
                setCentreText(event.target.value);
                const [lat, lon] = event.target.value.split(',').map((part) => Number(part.trim()));
                if (lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) setCentre({ lat, lon });
              }}
              placeholder="13.0827, 80.2707"
            />
          </label>
          <button type="button" className="button button-outline" onClick={locate}>
            <CrosshairIcon weight="bold" aria-hidden="true" /> {t('useLocation')}
          </button>
        </div>
        <button type="submit" className="button button-solid" disabled={loading || key === ''}>
          {data === undefined ? t('wardOpen') : (
            <>
              <ArrowClockwiseIcon weight="bold" aria-hidden="true" /> {t('wardRefresh')}
            </>
          )}
        </button>
      </form>

      {error !== undefined && <p className="notice notice-error">{error}</p>}
      {loading && data === undefined && (
        <div className="empty">
          <Mascot mood="watch" size={120} />
          <p className="loading">{t('loading')}…</p>
        </div>
      )}

      {data !== undefined && (
        <nav className="ward-tabs" role="tablist" aria-label="Console">
          {WARD_TABS.map((item) => {
            const TabIcon = item.icon;
            return (
              <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>
                <TabIcon weight={tab === item.id ? 'fill' : 'regular'} /> {item.label}
              </button>
            );
          })}
        </nav>
      )}

      {data !== undefined && (
        <div className="ward-grid" data-tab={tab}>
          <RescueQueue wardKey={key} centre={centre} />

          <section className="card" data-panel="risk">
            <div className="card-head">
              <h2>
                <WarningIcon weight="fill" aria-hidden="true" /> {t('wardAtRisk')}
              </h2>
              {data.snapshotFrom !== undefined && <span className="muted">{data.snapshotFrom.replace('T', ' ')}</span>}
            </div>
            {data.atRisk.length === 0 ? (
              <p className="muted">{t('wardNoRisk')}</p>
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th />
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
                        <td>
                          <strong>{percent(place.chanceHigh12h)}</strong>
                        </td>
                        <td>
                          <span className="level-chip" style={{ background: LEVEL[place.level].colour }}>
                            {levelName(place.level)}
                          </span>
                        </td>
                        <td>{place.worst24hMm}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" data-panel="reports">
            <div className="card-head">
              <h2>
                <DropIcon weight="fill" aria-hidden="true" /> {t('wardReports')}
              </h2>
            </div>
            {data.clusters.length === 0 ? (
              <p className="muted">{t('wardNoReports')}</p>
            ) : (
              <ul className="ward-list">
                {data.clusters.map((cluster) => (
                  <li key={`${String(cluster.point.lat)},${String(cluster.point.lon)}`}>
                    <strong>{DEPTH_WORD[cluster.deepest]}</strong>
                    <span>
                      {cluster.reports} report{cluster.reports === 1 ? '' : 's'}
                      {cluster.photosShowingWater > 0 ? `, ${String(cluster.photosShowingWater)} with a photo showing water` : ''}, latest {since(cluster.latest)}
                    </span>
                    <a href={mapLink(cluster.point)} target="_blank" rel="noreferrer">
                      {cluster.point.lat.toFixed(4)}, {cluster.point.lon.toFixed(4)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card" data-panel="checkins">
            <div className="card-head">
              <h2>
                <HandHeartIcon weight="fill" aria-hidden="true" /> {t('wardCheckIns')}
              </h2>
            </div>
            {data.checkIns.length === 0 ? (
              <p className="muted">{t('wardNoCheckIns')}</p>
            ) : (
              <ul className="ward-list">
                {data.checkIns.map((checkIn) => (
                  <li key={checkIn.id} className={checkIn.state === 'ESCALATED' ? 'ward-urgent' : ''}>
                    <strong>{checkIn.state === 'ESCALATED' ? 'Not answered' : checkIn.state === 'PROMPTED' ? 'Volunteer asked' : 'Confirmed safe'}</strong>
                    <span>since {since(checkIn.since)}</span>
                    <a href={mapLink(checkIn.point)} target="_blank" rel="noreferrer">
                      {checkIn.point.lat.toFixed(4)}, {checkIn.point.lon.toFixed(4)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted">
              {data.checkInsIdle} {t('wardWaiting')}.
            </p>
          </section>

          <section className="card" data-panel="desilt">
            <div className="card-head">
              <h2>
                <BroomIcon weight="fill" aria-hidden="true" /> {t('wardDesilt')}
              </h2>
            </div>
            <p className="muted">{t('wardDesiltIntro')}</p>
            <ol className="ward-list ward-ranked">
              {data.desilting.map((street) => (
                <li key={street.name}>
                  <strong>{street.name}</strong>
                  <span>{street.reasons.join('; ')}</span>
                  <span className="ward-score">{street.score}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}

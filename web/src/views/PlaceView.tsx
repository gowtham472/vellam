import {
  ArrowLeftIcon,
  ArrowsOutIcon,
  CameraIcon,
  CarProfileIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  CloudSlashIcon,
  CubeIcon,
  MapTrifoldIcon,
  UsersThreeIcon,
  DropIcon,
  MapPinIcon,
  MountainsIcon,
  PhoneIcon,
  RoadHorizonIcon,
  TreeEvergreenIcon,
  WavesIcon,
  WhatsappLogoIcon,
} from '../icons.tsx';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { PlaceView as PlaceData, TrackRecordResult } from '../../../engine/src/api/service.ts';
import { formatHour } from '../../../engine/src/core/assess.ts';
import { distanceMetres } from '../../../engine/src/core/geo.ts';
import type { Level, Outlook, Point, RainWindow, WaterDepth, WaterReport } from '../../../engine/src/core/types.ts';
import { api, type Place } from '../api.ts';
import { placeLink } from '../App.tsx';
import { CityMap } from '../components/CityMap.tsx';
import { loadPlaces, pickedName } from '../components/Finder.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { useText } from '../i18n.ts';
import CountUp from '../vendor/react-bits/CountUp.tsx';
import { AlertsForm } from '../components/AlertsForm.tsx';
import { CheckInForm } from '../components/CheckInForm.tsx';
import { saveAnswer, savedAnswer, type HigherSpot } from '../offline.ts';
import { LEVEL, SOURCE_LABEL } from '../level.ts';
import { stormName } from '../storms.ts';

// The 3D map brings a large library with it, so it is fetched after the answer is on screen.
const TerrainScene = lazy(() =>
  import('./TerrainView.tsx').then((module) => ({
    default: module.TerrainScene,
  })),
);

const PHOTO_EDGE = 1024;

/**
 * Shrinks a photo so its longer side is 1024 pixels and returns it as a JPEG data URL. The
 * model reads at most about a megapixel, so sending more would only cost the resident data.
 */
async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('The photo could not be drawn');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

const DEPTHS: readonly WaterDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST'];
const NEARBY_METRES = 2500;
/** A city on the national list names any spot this close to its centre. */
const CITY_METRES = 6000;

function Timeline({ windows, outlook }: { windows: readonly RainWindow[]; outlook?: Outlook }) {
  const tallest = Math.max(10, ...windows.map((window) => window.rainMm));
  return (
    <ol className="timeline">
      {windows.map((window, index) => (
        <li key={window.start} className={window.tideLocked === true ? 'tide-locked' : undefined} title={window.tideLocked === true ? 'Heavy rain at high tide' : undefined}>
          {outlook !== undefined && <span className="window-chance">{percentOf(outlook.windows[index]?.chances.HIGH)}</span>}
          <span className="rain-mm">{window.rainMm > 0 ? String(window.rainMm) : ''}</span>
          <span className="bar-track">
            <span
              className="bar"
              style={{
                height: `${String(Math.max(4, (window.rainMm / tallest) * 100))}%`,
                background: LEVEL[window.level].colour,
              }}
            />
          </span>
          <span className="when">{formatHour(window.start).replace(/^(\w+) \d+ \w+, /, '$1 ')}</span>
        </li>
      ))}
    </ol>
  );
}

function percentOf(chance: number | undefined): string {
  return chance === undefined ? '' : `${String(Math.round(chance * 100))}%`;
}

const CHANCE_LEVELS: readonly Exclude<Level, 'LOW'>[] = ['WATCH', 'HIGH', 'SEVERE'];

/** How the ensemble's runs spread across the levels, as three bars. */
function OutlookCard({ outlook }: { outlook: Outlook }) {
  const { t } = useText();
  return (
    <section className="card">
      <div className="card-head">
        <h2>
          <ChartBarIcon weight="fill" aria-hidden="true" /> {t('chanceTitle')}
        </h2>
        <span className="muted">
          {outlook.members} {t('chanceRuns')}
        </span>
      </div>
      <ul className="chances">
        {CHANCE_LEVELS.map((level) => (
          <li key={level}>
            <span className="chance-label">{t(level === 'WATCH' ? 'chanceWatch' : level === 'HIGH' ? 'chanceHigh' : 'chanceSevere')}</span>
            <span className="chance-track">
              <span
                className="chance-bar"
                style={{
                  width: `${String(Math.round(outlook.overall[level] * 100))}%`,
                  background: LEVEL[level].colour,
                }}
              />
            </span>
            <strong>{percentOf(outlook.overall[level])}</strong>
          </li>
        ))}
      </ul>
      <p className="muted">{t('chanceNote')}</p>
    </section>
  );
}

/** Higher ground found on an earlier visit, shown when the network is gone and the 3D map cannot load. */
function SavedSpots({ spots }: { spots: readonly HigherSpot[] }) {
  const { t } = useText();
  return (
    <section className="card">
      <div className="card-head">
        <h2>
          <CarProfileIcon weight="fill" aria-hidden="true" /> {t('higherSaved')}
        </h2>
      </div>
      <ol className="spots">
        {spots.map((spot, index) => (
          <li key={`${String(spot.point.lat)},${String(spot.point.lon)}`}>
            <span className="spot-number">{index + 1}</span>
            <span>
              <strong>
                {Math.round(spot.metres)} m {t('away')}
              </strong>
              <small>
                {spot.height.toFixed(1)} m, {spot.point.lat.toFixed(5)}, {spot.point.lon.toFixed(5)}
              </small>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ago(iso: string): string {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return minutes < 60 ? `${String(minutes)} min ago` : `${String(Math.round(minutes / 60))} h ago`;
}

/** The place page in four parts, so no part is buried under the others. */
type PlaceTab = 'now' | 'ground' | 'why' | 'help';

export function PlaceView({ point, date, focus }: { point: Point; date?: string; focus?: 'report' }) {
  const { t, language, levelName, depthName, helplineName, advice: adviceFor } = useText();
  const [data, setData] = useState<PlaceData>();
  const [error, setError] = useState<string>();
  const [record, setRecord] = useState<TrackRecordResult>();
  const [places, setPlaces] = useState<Place[]>([]);
  const [reports, setReports] = useState<WaterReport[]>([]);
  const [reported, setReported] = useState<WaterReport>();
  const [photo, setPhoto] = useState<string>();
  const [photoError, setPhotoError] = useState(false);
  const [sending, setSending] = useState(false);
  const [flat, setFlat] = useState(false);
  const [tab, setTab] = useState<PlaceTab>(focus === 'report' && date === undefined ? 'help' : 'now');
  const [offline, setOffline] = useState<{
    savedAt: string;
    spots?: readonly HigherSpot[];
  }>();

  // Opened from "Report water here": go straight to the report form once the page is drawn.
  useEffect(() => {
    if (focus !== 'report' || data === undefined) return;
    window.setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  }, [focus, data]);

  useEffect(() => {
    api.assess(point, date).then(
      (result) => {
        setData(result);
        setReports([...result.reports]);
      },
      (reason: unknown) => {
        // Without a network, the answer saved on an earlier visit is better than none.
        const saved = date === undefined ? savedAnswer(point) : undefined;
        if (saved !== undefined) {
          setData(saved.view);
          setReports([...saved.view.reports]);
          setOffline({
            savedAt: saved.savedAt,
            ...(saved.spots === undefined ? {} : { spots: saved.spots }),
          });
          return;
        }
        setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    loadPlaces().then(setPlaces, () => undefined);
    if (date === undefined) api.trackRecord(point).then(setRecord, () => undefined);
    // The view is keyed by place and date, so this runs once per place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const near = useMemo(() => {
    let best: { place: Place; metres: number } | undefined;
    for (const place of places) {
      const metres = distanceMetres(point, place);
      if (metres <= (place.kind === 'CITY' ? CITY_METRES : NEARBY_METRES) && (best === undefined || metres < best.metres)) best = { place, metres };
    }
    return best;
  }, [places, point]);

  const title = near?.place.name ?? pickedName(point) ?? `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`;
  const backHref = date === undefined ? '#/check' : `#/replay/${date}`;

  useEffect(() => {
    if (data !== undefined && date === undefined && offline === undefined) saveAnswer(point, title, data);
    // Saved again once the place's name is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, title]);

  if (error !== undefined) {
    return (
      <div className="stack">
        <a className="back" href={backHref}>
          <ArrowLeftIcon weight="bold" aria-hidden="true" /> {t('back')}
        </a>
        <div className="empty">
          <Mascot mood="dizzy" size={140} />
          <p className="notice notice-error">{error}</p>
        </div>
      </div>
    );
  }
  if (data === undefined) {
    return (
      <div className="empty">
        <Mascot mood="watch" size={160} interactive />
        <p className="loading">{t('loading')}…</p>
      </div>
    );
  }

  const { assessment, guidance, helplines } = data;
  const advice = adviceFor(assessment.level, guidance);
  const look = LEVEL[assessment.level];
  const LevelIcon = look.icon;
  const shareText = [
    `Vellam flood check${near === undefined ? '' : `, ${near.place.name}`}: ${assessment.level}.`,
    guidance.headline + '.',
    assessment.peak === undefined ? '' : `Worst around ${formatHour(assessment.peak.start)}.`,
    `${location.origin}/${placeLink(point.lat, point.lon)}`,
  ]
    .filter(Boolean)
    .join(' ');

  const tabs: readonly {
    id: PlaceTab;
    label: string;
    icon: typeof CheckCircleIcon;
  }[] = [
    { id: 'now', label: t('tabNow'), icon: CheckCircleIcon },
    { id: 'ground', label: t('tabGround'), icon: MountainsIcon },
    { id: 'why', label: t('why'), icon: ChartBarIcon },
    ...(date === undefined ? [{ id: 'help' as const, label: t('tabHelp'), icon: DropIcon }] : []),
  ];

  const sendReport = (depth: WaterDepth) => {
    setSending(true);
    api.report(point, depth, photo).then(
      (report) => {
        setReports([report, ...reports]);
        setReported(report);
      },
      (reason: unknown) => {
        setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
  };

  return (
    <div className="stack">
      <a className="back" href={backHref}>
        <ArrowLeftIcon weight="bold" aria-hidden="true" /> {date === undefined ? t('back') : stormName(date)}
      </a>

      {offline !== undefined && (
        <p className="notice notice-warn offline-note">
          <CloudSlashIcon weight="bold" aria-hidden="true" /> {t('offlineSaved')} {ago(offline.savedAt)}.
        </p>
      )}

      <section className="verdict" style={{ background: look.colour }}>
        <div className="verdict-copy">
          <span className="verdict-badge">{date !== undefined ? `${t('replayBadge')}: ${stormName(date)}` : offline === undefined ? t('live') : t('offlineTitle')}</span>
          <p className="verdict-where">
            <MapPinIcon weight="fill" aria-hidden="true" /> {title}
          </p>
          <h1>
            <LevelIcon weight="fill" aria-hidden="true" /> {levelName(assessment.level)}
          </h1>
          <p className="verdict-headline">{advice.headline}</p>
          {assessment.raisedByReports === true && (
            <p className="verdict-peak">
              <UsersThreeIcon weight="fill" aria-hidden="true" /> {t('raisedByReports')}
            </p>
          )}
          {assessment.peak !== undefined && (
            <p className="verdict-peak">
              <ClockIcon weight="bold" aria-hidden="true" /> {t('worstAround')} {formatHour(assessment.peak.start)}
            </p>
          )}
          {assessment.outlook !== undefined && (
            <p className="verdict-peak">
              <ChartBarIcon weight="fill" aria-hidden="true" /> {t('chanceHigh')}: {percentOf(assessment.outlook.overall.HIGH)} ({assessment.outlook.members} {t('chanceRuns')})
            </p>
          )}
        </div>
        <div className="verdict-mascot">
          <Mascot mood={look.mood} size={170} interactive />
        </div>
      </section>

      <div className="place-tabs" role="tablist" aria-label={title}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`place-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`place-panel-${item.id}`}
            className={tab === item.id ? 'place-tab place-tab-on' : 'place-tab'}
            onClick={() => setTab(item.id)}
          >
            <item.icon weight={tab === item.id ? 'fill' : 'bold'} aria-hidden="true" /> {item.label}
          </button>
        ))}
      </div>

      {tab === 'now' && (
        <div className="place-panel place-panel-columns" role="tabpanel" id="place-panel-now" aria-labelledby="place-tab-now">
          <section className="card">
            <div className="card-head">
              <h2>{t('whatToDo')}</h2>
            </div>
            <ul className="actions">
              {advice.actions.map((action) => (
                <li key={action}>
                  <CheckCircleIcon weight="fill" aria-hidden="true" style={{ color: look.colour }} />
                  {action}
                </li>
              ))}
            </ul>
            <a className="button button-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
              <WhatsappLogoIcon weight="fill" aria-hidden="true" /> {t('share')}
            </a>
            <div className="helplines helplines-compact">
              {helplines.map((line) => (
                <a key={line.number} className="helpline" href={`tel:${line.number}`}>
                  <PhoneIcon weight="fill" aria-hidden="true" />
                  <strong>{line.number}</strong>
                  <span>{helplineName(line)}</span>
                </a>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>{date === undefined ? t('next48') : `${t('hoursFrom')} ${formatHour(assessment.from)}`}</h2>
              <span className="muted">mm / 6 h</span>
            </div>
            <Timeline windows={assessment.windows} {...(assessment.outlook === undefined ? {} : { outlook: assessment.outlook })} />
            {assessment.outlook !== undefined && (
              <p className="muted timeline-note">
                {t('chanceRow')} {t('next48').toLowerCase()}
              </p>
            )}
          </section>

          {assessment.outlook !== undefined && <OutlookCard outlook={assessment.outlook} />}

          {offline?.spots !== undefined && offline.spots.length > 0 && <SavedSpots spots={offline.spots} />}
        </div>
      )}

      {tab === 'ground' && (
        <div className="place-panel" role="tabpanel" id="place-panel-ground" aria-labelledby="place-tab-ground">
          <section className="card">
            <div className="card-head">
              <h2>{t('thisSpot')}</h2>
              <div className="switch" role="group" aria-label={t('thisSpot')}>
                <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>
                  <CubeIcon weight="fill" aria-hidden="true" /> 3D
                </button>
                <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>
                  <MapTrifoldIcon weight="fill" aria-hidden="true" /> 2D
                </button>
              </div>
            </div>
            <dl className="facts facts-strip">
              <div>
                <MountainsIcon weight="duotone" aria-hidden="true" />
                <dt>{t('groundHeight')}</dt>
                <dd>{assessment.terrain.elevation} m</dd>
              </div>
              <div>
                <WavesIcon weight="duotone" aria-hidden="true" />
                <dt>{t('nearestWater')}</dt>
                <dd>
                  {assessment.nearestWater !== undefined
                    ? `${assessment.nearestWater.name || assessment.nearestWater.kind}, ${String(assessment.nearestWater.distanceMetres)} m`
                    : assessment.mapped || assessment.waterSearched === true
                      ? t('noneWithinKm')
                      : t('notMapped')}
                </dd>
              </div>
              <div>
                <RoadHorizonIcon weight="duotone" aria-hidden="true" />
                <dt>{assessment.cityId === 'chennai' && assessment.historyThrough ? t('flooded2015') : 'Flood history'}</dt>
                <dd>{!assessment.historyThrough ? t('notMapped') : assessment.floodedStreetMetres === undefined ? t('noneWithinKm') : `${String(assessment.floodedStreetMetres)} m`}</dd>
              </div>
              {assessment.catchment !== undefined && (
                <div>
                  <TreeEvergreenIcon weight="duotone" aria-hidden="true" />
                  <dt>{t('catchmentFact')}</dt>
                  <dd>{assessment.catchment.areaKm2} km²</dd>
                </div>
              )}
              {assessment.tidal === true && (
                <div>
                  <WavesIcon weight="duotone" aria-hidden="true" />
                  <dt>{t('tideFact')}</dt>
                  <dd>{assessment.windows.some((window) => window.tideLocked === true) ? t('tideLocked') : t('tideCoastal')}</dd>
                </div>
              )}
            </dl>
            {offline !== undefined ? null : flat ? (
              <CityMap focus={{ point, level: assessment.level }} reports={reports} onPick={(picked) => (location.hash = placeLink(picked.lat, picked.lon, date))} />
            ) : (
              <Suspense fallback={<p className="scene-loading">{t('loading')}…</p>}>
                <TerrainScene point={point} reports={reports} />
              </Suspense>
            )}
            <a className="button button-outline" href={`#/3d/${point.lat.toFixed(5)},${point.lon.toFixed(5)}${date === undefined ? '' : `/${date}`}`}>
              <ArrowsOutIcon weight="bold" aria-hidden="true" /> {t('see3d')}
            </a>
          </section>
        </div>
      )}

      {tab === 'why' && (
        <div className="place-panel place-panel-columns" role="tabpanel" id="place-panel-why" aria-labelledby="place-tab-why">
          <section className="card">
            <div className="card-head">
              <h2>{t('why')}</h2>
            </div>
            {language !== 'en' && <p className="muted">{t('whyNote')}</p>}
            <ul className="evidence">
              {assessment.evidence.map((item) => (
                <li key={item.statement}>
                  <span className={`source source-${item.source.toLowerCase()}`}>{SOURCE_LABEL[item.source]}</span>
                  <span>
                    {item.statement}.{' '}
                    {item.link !== undefined && (
                      <a href={item.link} target="_blank" rel="noreferrer">
                        Source
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {record !== undefined && (
            <section className="card">
              <div className="card-head">
                <h2>{t('trackTitle')}</h2>
              </div>
              <p className="muted">{t('trackIntro')}</p>
              <ul className="scores">
                <li>
                  <strong>
                    {record.record.matched}/{record.record.days}
                  </strong>
                  {t('days')} {t('matched')}
                </li>
                <li>
                  <strong>
                    <CountUp to={record.record.underForecast} duration={0.8} />
                  </strong>
                  {t('under')}
                </li>
                <li>
                  <strong>
                    <CountUp to={record.record.overForecast} duration={0.8} />
                  </strong>
                  {t('over')}
                </li>
              </ul>
              <p className="muted">
                {record.record.heavyDays === 0
                  ? t('heavyNone')
                  : `${t('heavyDays')}: ${String(record.record.heavyDays)}, forecast as heavy: ${String(record.record.heavyDaysForecast)}.`}
              </p>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('dateCol')}</th>
                      <th>{t('forecastCol')}</th>
                      <th>{t('fellCol')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {[...record.checks]
                      .reverse()
                      .slice(0, 8)
                      .map((check) => (
                        <tr key={check.date}>
                          <td>{check.date}</td>
                          <td>{check.forecastMm} mm</td>
                          <td>{check.observedMm} mm</td>
                          <td className={`verdict-${check.verdict.toLowerCase()}`}>
                            {check.verdict === 'MATCHED' ? t('matched') : check.verdict === 'UNDER_FORECAST' ? t('under') : t('over')}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'help' && (
        <div className="place-panel place-panel-columns" role="tabpanel" id="place-panel-help" aria-labelledby="place-tab-help">
          <section className={['card', focus === 'report' ? 'card-focus' : ''].join(' ').trim()} id="report">
            <div className="card-head">
              <h2>
                <DropIcon weight="fill" aria-hidden="true" /> {t('reportTitle')}
              </h2>
            </div>
            {reported !== undefined ? (
              <div className="thanks">
                <Mascot mood="wink" size={72} />
                <div className="thanks-copy">
                  <p className="notice">{t('reportThanks')}</p>
                  {photo !== undefined && (
                    <p className={reported.photo?.verdict === 'SHOWS_WATER' ? 'notice' : 'notice notice-warn'}>
                      {reported.photo === undefined
                        ? t('photoUnchecked')
                        : reported.photo.verdict === 'SHOWS_WATER'
                          ? `${t('photoShows')} (${String(Math.round(reported.photo.waterProbability * 100))}%)`
                          : reported.photo.verdict === 'NO_WATER'
                            ? t('photoNone')
                            : t('photoUnclear')}
                      .
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <>
                <label className="photo-pick">
                  <CameraIcon weight="fill" aria-hidden="true" />
                  <span>{photo === undefined ? t('photoAdd') : t('photoReady')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file === undefined) return;
                      shrinkPhoto(file).then(
                        (shrunk) => {
                          setPhoto(shrunk);
                          setPhotoError(false);
                        },
                        () => {
                          setPhotoError(true);
                        },
                      );
                    }}
                  />
                </label>
                {photo !== undefined && <img className="photo-preview" src={photo} alt="" />}
                {photoError && <p className="notice notice-warn">{t('photoFailed')}</p>}
                <div className="depths">
                  {DEPTHS.map((depth) => (
                    <button key={depth} type="button" className="button button-outline" disabled={sending} onClick={() => sendReport(depth)}>
                      {depthName(depth)}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="muted">
              {t('reportNote')} {t('photoNote')}
            </p>
            <h3>{t('reportsNearby')}</h3>
            {reports.length === 0 ? (
              <p className="muted">{t('noReports')}</p>
            ) : (
              <ul className="reports">
                {reports.slice(0, 8).map((report) => (
                  <li key={report.id}>
                    <strong>{depthName(report.depth)}</strong>
                    {report.photo !== undefined && report.photo.verdict !== 'UNCLEAR' && (
                      <span className={report.photo.verdict === 'SHOWS_WATER' ? 'tag tag-good' : 'tag'}>
                        <CameraIcon weight="fill" aria-hidden="true" /> {t(report.photo.verdict === 'SHOWS_WATER' ? 'photoBadge' : 'photoBadgeNone')}
                      </span>
                    )}
                    <span className="muted">
                      {Math.round(distanceMetres(point, report.point))} m away, {ago(report.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="place-panel-stack">
            <AlertsForm street={{ point, name: near?.place.name ?? 'your street' }} />
            {offline === undefined && <CheckInForm point={point} />}
          </div>
        </div>
      )}
    </div>
  );
}

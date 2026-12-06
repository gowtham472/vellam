import { BatteryLowIcon, BroadcastIcon, ChatTextIcon, DeviceMobileIcon, LifebuoyIcon, PhoneIcon, WifiHighIcon, WifiSlashIcon } from '../icons.tsx';
import { useCallback, useEffect, useState } from 'react';
import type { SosChannel, SosForRescuer, SosQueue, SosStatus } from '../../../engine/src/core/triage.ts';
import type { GatewayList, Point } from '../../../engine/src/core/types.ts';
import { api } from '../api.ts';
import { useText } from '../i18n.ts';

/** How often the queue refreshes while the console is open. A rescue queue must not go stale on screen. */
const REFRESH_MS = 15_000;
/**
 * Rescue is coordinated across the city, not the ward zone: a boat team two wards away may
 * be the nearest. Requests are listed city-wide by priority, each with its distance from
 * the zone centre.
 */
const CITY_METRES = 30_000;

const PRIORITY_COLOUR = { P1: '#b71c1c', P2: '#e65100', P3: '#b7791f', P4: '#2e7d32' } as const;
const DEPTH = { NONE: 'No water inside', ANKLE: 'Ankle deep', KNEE: 'Knee deep', WAIST: 'Waist deep', CHEST: 'Chest deep', ROOF: 'On roof / above head' } as const;
const CHANNEL: Record<SosChannel, { label: string; icon: typeof BroadcastIcon }> = {
  APP: { label: 'App', icon: DeviceMobileIcon },
  SMS: { label: 'SMS', icon: ChatTextIcon },
  RELAY: { label: 'Relayed', icon: DeviceMobileIcon },
  LORA: { label: 'LoRa mesh', icon: BroadcastIcon },
};
/** The next steps a rescuer can take from each status. */
const NEXT: Record<SosStatus, readonly SosStatus[]> = {
  OPEN: ['ACKNOWLEDGED', 'EN_ROUTE', 'CLOSED'],
  ACKNOWLEDGED: ['EN_ROUTE', 'RESCUED', 'CLOSED'],
  EN_ROUTE: ['RESCUED', 'CLOSED'],
  RESCUED: [],
  CLOSED: [],
};

function mapLink(point: Point): string {
  return `https://www.openstreetmap.org/?mlat=${String(point.lat)}&mlon=${String(point.lon)}#map=17/${String(point.lat)}/${String(point.lon)}`;
}

function waited(minutes: number): string {
  return minutes < 60 ? `${String(minutes)} min` : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}

function people(request: SosForRescuer): string {
  const { facts } = request;
  const parts = [
    facts.children > 0 ? `${String(facts.children)} child${facts.children === 1 ? '' : 'ren'}` : '',
    facts.elderly > 0 ? `${String(facts.elderly)} elderly` : '',
    facts.disabled > 0 ? `${String(facts.disabled)} disabled` : '',
  ].filter((part) => part !== '');
  return `${String(facts.people)} ${facts.people === 1 ? 'person' : 'people'}${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`;
}

function flags(request: SosForRescuer): string[] {
  const { facts } = request;
  return [
    facts.rising ? 'water rising' : '',
    facts.canMoveUp ? '' : 'cannot move up',
    facts.medical ? 'medical need' : '',
    facts.injured ? 'injured' : '',
  ].filter((flag) => flag !== '');
}

/**
 * The rescue queue and the mesh gateways, inside the ward console. Refreshes itself, and
 * each request can be moved forward with a note the sender sees: in the app, or over the
 * radio for a request that came in on the LoRa mesh.
 */
export function RescueQueue({ wardKey, centre }: { wardKey: string; centre: Point }) {
  const { t } = useText();
  const [queue, setQueue] = useState<SosQueue>();
  const [gateways, setGateways] = useState<GatewayList>();
  const [error, setError] = useState<string>();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>();

  const load = useCallback(() => {
    Promise.all([api.sosQueue(centre, CITY_METRES, wardKey), api.gateways(wardKey)]).then(
      ([sos, mesh]) => {
        setQueue(sos);
        setGateways(mesh);
        setError(undefined);
      },
      (reason: unknown) => {
        setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
  }, [centre, wardKey]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [load]);

  const move = (request: SosForRescuer, status: SosStatus) => {
    setBusy(request.id);
    api
      .sosStatus(request.id, status, wardKey, notes[request.id])
      .then(
        () => {
          setNotes((current) => ({ ...current, [request.id]: '' }));
          load();
        },
        (reason: unknown) => {
          setError(reason instanceof Error ? reason.message : String(reason));
        },
      )
      .finally(() => {
        setBusy(undefined);
      });
  };

  const label: Record<SosStatus, string> = {
    OPEN: 'Open',
    ACKNOWLEDGED: t('sosAcknowledge'),
    EN_ROUTE: t('sosDispatch'),
    RESCUED: t('sosRescued'),
    CLOSED: t('sosClose'),
  };

  return (
    <>
      <section className="card sos-card" data-panel="queue">
        <div className="card-head">
          <h2>
            <LifebuoyIcon weight="fill" aria-hidden="true" /> {t('sosTitle')}
          </h2>
          {queue !== undefined && (
            <div className="sos-totals">
              {(['P1', 'P2', 'P3', 'P4'] as const).map((priority) => (
                <span key={priority} className="level-chip" style={{ background: PRIORITY_COLOUR[priority] }}>
                  {priority}: {queue.totals[priority]}
                </span>
              ))}
              <span className="muted">
                {queue.totals.people} {t('sosPeople')}, {queue.totals.vulnerable} {t('sosVulnerable')}
              </span>
            </div>
          )}
        </div>
        <p className="muted">{t('sosIntro')}</p>
        {error !== undefined && <p className="notice notice-error">{error}</p>}
        {queue !== undefined && queue.requests.length === 0 && <p className="muted">{t('sosNone')}</p>}
        <ul className="sos-list">
          {queue?.requests.map((request) => {
            const channel = CHANNEL[request.channel];
            const ChannelIcon = channel.icon;
            return (
              <li key={request.id} className={`sos-item sos-${request.triage.priority.toLowerCase()}`}>
                <div className="sos-line">
                  <span className="level-chip" style={{ background: PRIORITY_COLOUR[request.triage.priority] }}>
                    {request.triage.priority}
                  </span>
                  <strong>{DEPTH[request.facts.depth]}</strong>
                  <span>{people(request)}</span>
                  <span className="sos-channel">
                    <ChannelIcon weight="bold" aria-hidden="true" /> {channel.label}
                  </span>
                  <span className="muted">
                    {request.status.replace('_', ' ').toLowerCase()} · {t('sosWaiting')} {waited(request.minutesWaiting)}
                  </span>
                </div>
                {flags(request).length > 0 && <div className="sos-flags">{flags(request).join(' · ')}</div>}
                <div className="sos-meta">
                  <a href={mapLink(request.point)} target="_blank" rel="noreferrer">
                    {request.point.lat.toFixed(5)}, {request.point.lon.toFixed(5)}
                  </a>
                  {request.distanceMetres !== undefined && <span>{(request.distanceMetres / 1000).toFixed(1)} km away</span>}
                  {request.contact !== undefined && (
                    <a href={`tel:${request.contact}`}>
                      <PhoneIcon weight="bold" aria-hidden="true" /> {request.contact}
                    </a>
                  )}
                  {request.facts.batteryPercent !== undefined && (
                    <span className={request.facts.batteryPercent <= 15 ? 'sos-low' : ''}>
                      <BatteryLowIcon weight="bold" aria-hidden="true" /> {request.facts.batteryPercent}%
                    </span>
                  )}
                  {request.radio !== undefined && (
                    <span title="Signal at the gateway that heard it">
                      <BroadcastIcon weight="bold" aria-hidden="true" /> {request.radio.node} via {request.radio.gatewayId}
                      {request.radio.rssi !== undefined ? `, ${String(request.radio.rssi)} dBm` : ''}
                      {request.radio.hops !== undefined ? `, ${String(request.radio.hops)} hop${request.radio.hops === 1 ? '' : 's'}` : ''}
                    </span>
                  )}
                </div>
                <details className="sos-why">
                  <summary>Why {request.triage.priority}</summary>
                  <p>{request.triage.reasons.join(' · ')}</p>
                </details>
                {request.note !== undefined && <p className="sos-note">Note sent: {request.note}</p>}
                {NEXT[request.status].length > 0 && (
                  <div className="sos-actions">
                    <input
                      aria-label={t('sosNote')}
                      placeholder={t('sosNote')}
                      maxLength={200}
                      value={notes[request.id] ?? ''}
                      onChange={(event) => {
                        setNotes((current) => ({ ...current, [request.id]: event.target.value }));
                      }}
                    />
                    {NEXT[request.status].map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={`button ${status === 'EN_ROUTE' ? 'button-solid' : 'button-outline'}`}
                        disabled={busy === request.id}
                        onClick={() => {
                          move(request, status);
                        }}
                      >
                        {label[status]}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card mesh-card" data-panel="mesh">
        <div className="card-head">
          <h2>
            <BroadcastIcon weight="fill" aria-hidden="true" /> {t('meshTitle')}
          </h2>
        </div>
        <p className="muted">{t('meshIntro')}</p>
        {gateways !== undefined && gateways.gateways.length === 0 && <p className="muted">{t('meshNone')}</p>}
        <ul className="ward-list">
          {gateways?.gateways.map((gateway) => (
            <li key={gateway.id} className={gateway.online ? '' : 'ward-urgent'}>
              <strong>
                {gateway.online ? <WifiHighIcon weight="bold" aria-hidden="true" /> : <WifiSlashIcon weight="bold" aria-hidden="true" />} {gateway.name} ·{' '}
                {gateway.online ? t('meshOnline') : t('meshOffline')}
              </strong>
              <span>
                Last report {gateway.secondsSinceSeen < 120 ? `${String(gateway.secondsSinceSeen)} s` : `${String(Math.round(gateway.secondsSinceSeen / 60))} min`} ago ·{' '}
                {gateway.radioConnected ? 'radio connected' : 'radio disconnected'} · {gateway.nodesHeard} nodes heard · {gateway.queued} waiting to send
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

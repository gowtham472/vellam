import { useCallback, useEffect, useState } from 'react';
import { formatSosCode } from '../../../engine/src/core/sos-code.ts';
import { PRIORITY_LABEL, SOS_DEPTHS, triage, type Priority, type SosDepth, type SosFacts } from '../../../engine/src/core/triage.ts';
import type { Point } from '../../../engine/src/core/types.ts';
import { api, UnreachableError, type SosReceipt } from '../api.ts';
import { NotchCard } from '../components/NotchCard.tsx';
import { locateThen } from '../components/Shell.tsx';
import {
  ArrowClockwiseIcon,
  BroadcastIcon,
  ChatTextIcon,
  CheckCircleIcon,
  CheckIcon,
  LocateIcon,
  PhoneCallIcon,
  SirenIcon,
  WifiSlashIcon,
} from '../icons.tsx';

/**
 * The SOS screen. It asks for facts, never for a priority: the priority it shows is
 * computed from them by the same function the server uses. The request is saved on this
 * device before anything else, sent when any network works, and can go by SMS or over a
 * LoRa radio when none does; all three carry the same id, so rescuers see it once.
 */

const STORE = 'vellam-sos';
const SMS_NUMBER = (import.meta.env['VITE_SMS_NUMBER'] as string | undefined) ?? '';
const POLL_MS = 20_000;

const DEPTH_LABEL: Record<SosDepth, string> = {
  NONE: 'No water inside',
  ANKLE: 'Ankle',
  KNEE: 'Knee',
  WAIST: 'Waist',
  CHEST: 'Chest',
  ROOF: 'On roof / over head',
};

const PRIORITY_TONE: Record<Priority, string> = { P1: '#c81e3a', P2: '#e8590c', P3: '#d99100', P4: '#1f9d6b' };

interface SavedSos {
  readonly id: string;
  readonly point: Point;
  readonly facts: SosFacts;
  readonly createdAt: string;
  readonly token?: string;
  readonly receipt?: SosReceipt;
}

function readSaved(): SavedSos[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(parsed) ? (parsed as SavedSos[]) : [];
  } catch {
    return [];
  }
}

function writeSaved(list: readonly SavedSos[]): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(list.slice(0, 10)));
  } catch {
    // Storage full or blocked: the request still goes, it is just not remembered here.
  }
}

function upsertSaved(entry: SavedSos): SavedSos[] {
  const next = [entry, ...readSaved().filter((saved) => saved.id !== entry.id)];
  writeSaved(next);
  return next;
}

function newId(): string {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function batteryPercent(): Promise<number | undefined> {
  const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
  try {
    const battery = await nav.getBattery?.();
    return battery === undefined ? undefined : Math.round(battery.level * 100);
  } catch {
    return undefined;
  }
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="counter">
      <span>{label}</span>
      <div className="counter-controls">
        <button type="button" className="round-button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Fewer: ${label}`} disabled={value <= min}>
          −
        </button>
        <strong aria-live="polite">{value}</strong>
        <button type="button" className="round-button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More: ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={['toggle', checked ? 'on' : ''].join(' ').trim()}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span />
      </span>
      <span>{label}</span>
    </label>
  );
}

/** Ways to send a request when there is no data connection. */
function OfflineWays({ entry }: { entry: SavedSos }) {
  const code = formatSosCode({ id: entry.id, point: entry.point, facts: entry.facts });
  const [copied, setCopied] = useState(false);
  return (
    <div className="offline-ways">
      <p className="sos-code" aria-label="SOS code">
        {code}
      </p>
      <div className="button-row">
        {SMS_NUMBER !== '' && (
          <a className="button button-solid" href={`sms:${SMS_NUMBER}?body=${encodeURIComponent(code)}`}>
            <ChatTextIcon weight="bold" /> Send by SMS
          </a>
        )}
        {'share' in navigator && (
          <button type="button" className="button button-outline" onClick={() => void navigator.share({ text: code }).catch(() => undefined)}>
            <BroadcastIcon weight="bold" /> Send with radio app
          </button>
        )}
        <button
          type="button"
          className="button button-outline"
          onClick={() =>
            void navigator.clipboard.writeText(code).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {copied ? <CheckIcon weight="bold" /> : null} {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      <p className="muted">
        Texts often get through when data does not. With a Meshtastic LoRa radio, paste the code into the Meshtastic app: the mesh carries it to a Vellam gateway.
      </p>
    </div>
  );
}

export function SosView() {
  const [point, setPoint] = useState<Point>();
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState<string>();
  const [facts, setFacts] = useState<SosFacts>({ depth: 'KNEE', rising: false, people: 1, children: 0, elderly: 0, disabled: 0, medical: false, injured: false, canMoveUp: true });
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string>();
  const [saved, setSaved] = useState<SavedSos[]>(readSaved);
  const [lastId, setLastId] = useState<string>();

  const locate = useCallback(() => {
    setLocating(true);
    setLocationError(undefined);
    locateThen(
      (lat, lon) => {
        setPoint({ lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 });
        setLocating(false);
      },
      (message) => {
        setLocationError(message);
        setLocating(false);
      },
    );
  }, []);

  useEffect(locate, [locate]);

  const deliver = useCallback(async (entry: SavedSos): Promise<'sent' | 'queued' | 'refused'> => {
    try {
      const receipt = await api.sendSos(entry.id, entry.point, entry.facts, entry.token);
      const token = receipt.token ?? entry.token;
      setSaved(upsertSaved({ ...entry, receipt, ...(token === undefined ? {} : { token }) }));
      return 'sent';
    } catch (error) {
      if (error instanceof UnreachableError) return 'queued';
      setRefused(error instanceof Error ? error.message : String(error));
      return 'refused';
    }
  }, []);

  // Anything still waiting goes the moment the browser is back online.
  useEffect(() => {
    const retry = () => {
      for (const entry of readSaved().filter((item) => item.receipt === undefined)) void deliver(entry);
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [deliver]);

  // Follows the open requests, so "team on the way" shows without a reload.
  useEffect(() => {
    const refresh = () => {
      for (const entry of readSaved()) {
        if (entry.token === undefined || entry.receipt === undefined || ['RESCUED', 'CLOSED'].includes(entry.receipt.status)) continue;
        api.sosReceipt(entry.id, entry.token).then(
          (receipt) => setSaved(upsertSaved({ ...entry, receipt })),
          () => undefined,
        );
      }
    };
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const result = triage(facts);
  const vulnerable = facts.children + facts.elderly + facts.disabled;
  const problem = vulnerable > facts.people ? 'Children, elderly and disabled cannot be more than the number of people.' : undefined;

  const send = async () => {
    if (point === undefined || problem !== undefined) return;
    setSending(true);
    setRefused(undefined);
    const battery = await batteryPercent();
    const entry: SavedSos = { id: newId(), point, facts: { ...facts, ...(battery === undefined ? {} : { batteryPercent: battery }) }, createdAt: new Date().toISOString() };
    // Saved first: whatever happens to the network, the request is not lost.
    setSaved(upsertSaved(entry));
    setLastId(entry.id);
    await deliver(entry);
    setSending(false);
  };

  const cancel = (entry: SavedSos) => {
    if (entry.token === undefined) return;
    api.cancelSos(entry.id, entry.token).then(
      (receipt) => setSaved(upsertSaved({ ...entry, receipt })),
      () => undefined,
    );
  };

  const last = saved.find((entry) => entry.id === lastId);
  const set = (patch: Partial<SosFacts>) => setFacts((current) => ({ ...current, ...patch }));
  /**
   * Children, elderly and disabled people are people too: adding one raises the head count to
   * at least them plus the sender, so nobody has to count twice. A sender who is one of them
   * can lower it by one; it cannot go below the people listed.
   */
  const setGroup = (patch: Partial<Pick<SosFacts, 'children' | 'elderly' | 'disabled'>>) =>
    setFacts((current) => {
      const next = { ...current, ...patch };
      return { ...next, people: Math.max(next.people, next.children + next.elderly + next.disabled + 1) };
    });

  return (
    <div className="sos-page">
      <NotchCard
        mood="alert"
        tone="red"
        mascotSize={150}
        className="sos-notch"
        action={
          <>
            <a className="button button-call" href="tel:112">
              <PhoneCallIcon weight="bold" /> Call 112
            </a>
            <a className="sos-secondary" href="tel:1070">
              or 1070, the state control room
            </a>
          </>
        }
      >
        <div className="sos-notch-copy">
          <h1>Need rescue now?</h1>
          <p>If you can make a call, call 112 first. Then send the form below, so rescue teams see where you are and who is with you.</p>
        </div>
      </NotchCard>

      <section className="card sos-location">
        <LocateIcon weight="bold" size={22} />
        <div>
          <strong>{point !== undefined ? 'Location found' : locating ? 'Finding your location…' : 'Location needed'}</strong>
          <span className="muted">
            {point !== undefined ? `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}` : (locationError ?? 'Rescuers need to know where you are.')}
          </span>
        </div>
        <button type="button" className="button button-outline button-small" onClick={locate} disabled={locating}>
          <ArrowClockwiseIcon weight="bold" /> {point === undefined ? 'Try again' : 'Update'}
        </button>
      </section>

      <section className="card sos-form">
        <h2>How deep is the water where you are?</h2>
        <div className="depth-grid" role="radiogroup" aria-label="Water depth">
          {SOS_DEPTHS.map((depth, index) => (
            <button key={depth} type="button" role="radio" aria-checked={facts.depth === depth} className={['depth-option', facts.depth === depth ? 'active' : ''].join(' ').trim()} onClick={() => set({ depth })}>
              <span className="depth-gauge" aria-hidden="true">
                <span style={{ height: `${String(12 + index * 17)}%` }} />
              </span>
              {DEPTH_LABEL[depth]}
            </button>
          ))}
        </div>

        <h2>Who is with you?</h2>
        <div className="counter-grid">
          <Counter label="People, including you" value={facts.people} min={1} max={200} onChange={(people) => set({ people })} />
          <Counter label="Children" value={facts.children} min={0} max={200} onChange={(children) => setGroup({ children })} />
          <Counter label="Elderly" value={facts.elderly} min={0} max={200} onChange={(elderly) => setGroup({ elderly })} />
          <Counter label="Disabled or bedridden" value={facts.disabled} min={0} max={200} onChange={(disabled) => setGroup({ disabled })} />
        </div>

        <h2>Right now</h2>
        <div className="toggle-grid">
          <Toggle label="The water is still rising" checked={facts.rising} onChange={(rising) => set({ rising })} />
          <Toggle label="We can move to a higher floor or roof" checked={facts.canMoveUp} onChange={(canMoveUp) => set({ canMoveUp })} />
          <Toggle label="Someone needs medicine, oxygen or dialysis, or is pregnant" checked={facts.medical} onChange={(medical) => set({ medical })} />
          <Toggle label="Someone is injured" checked={facts.injured} onChange={(injured) => set({ injured })} />
        </div>
      </section>

      <section className="sos-send" style={{ ['--priority' as string]: PRIORITY_TONE[result.priority] }}>
        <div className="priority-card">
          <span className="priority-badge">{result.priority}</span>
          <div>
            <strong>{PRIORITY_LABEL[result.priority]}</strong>
            <span>{result.reasons.join(' · ')}</span>
          </div>
        </div>
        {problem !== undefined && <p className="notice notice-error">{problem}</p>}
        <button type="button" className="button button-sos" onClick={() => void send()} disabled={sending || point === undefined || problem !== undefined}>
          <SirenIcon weight="bold" size={22} /> {sending ? 'Sending…' : 'Send SOS'}
        </button>
        <p className="muted">Rescuers see your location, depth and who is with you. No name is sent.</p>
      </section>

      {refused !== undefined && <p className="notice notice-error">{refused}</p>}

      {last?.receipt !== undefined && (
        <section className="sos-sent" role="status">
          <CheckCircleIcon weight="bold" size={30} />
          <div>
            <strong>
              Sent. Rescue teams can see you ({last.receipt.priority}, {last.receipt.priorityLabel.toLowerCase()}).
            </strong>
            <span>
              {last.receipt.status === 'EN_ROUTE'
                ? `A team is on the way${last.receipt.note === undefined ? '' : `: ${last.receipt.note}`}.`
                : 'Stay where you are if it is safe, and keep your phone on. Updates from the team appear here.'}
            </span>
          </div>
        </section>
      )}

      {last !== undefined && last.receipt === undefined && !sending && (
        <section className="card sos-queued">
          <h2>
            <WifiSlashIcon weight="bold" /> Saved on this phone, not sent yet
          </h2>
          <p>There is no connection to Vellam. Your request will go by itself when the network returns. Send it another way now:</p>
          <OfflineWays entry={last} />
          <button type="button" className="button button-outline" onClick={() => void deliver(last)}>
            <ArrowClockwiseIcon weight="bold" /> Try sending again
          </button>
        </section>
      )}

      {saved.length > 0 && (
        <section className="card">
          <h2>Your requests</h2>
          <ul className="sos-history">
            {saved.map((entry) => {
              const status = entry.receipt?.status;
              const open = status !== undefined && !['RESCUED', 'CLOSED'].includes(status);
              return (
                <li key={entry.id}>
                  <span className="priority-dot" style={{ background: PRIORITY_TONE[triage(entry.facts).priority] }}>
                    {triage(entry.facts).priority}
                  </span>
                  <div>
                    <strong>{status === undefined ? 'Waiting to send' : status === 'EN_ROUTE' ? 'Team on the way' : status.charAt(0) + status.slice(1).toLowerCase()}</strong>
                    <span className="muted">
                      {new Date(entry.createdAt).toLocaleString()} · {DEPTH_LABEL[entry.facts.depth]} · {entry.facts.people} people
                    </span>
                    {entry.receipt?.note !== undefined && <span className="sos-note">Rescue team: {entry.receipt.note}</span>}
                  </div>
                  {status === undefined && <OfflineWays entry={entry} />}
                  {open && (
                    <button type="button" className="button button-outline button-small" onClick={() => cancel(entry)}>
                      <CheckCircleIcon weight="bold" /> We are safe
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

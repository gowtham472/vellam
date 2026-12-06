import type { Point } from './types.ts';
import { SOS_DEPTHS, type SosFacts } from './triage.ts';

/**
 * A whole SOS in one SMS, for when mobile data is gone but texts still go through, and for
 * packets relayed phone to phone. The same text travels every channel, so a request that
 * arrives twice, once by SMS and once relayed, is recognised by its id and counted once.
 *
 *   VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23
 *
 * - `VL1`          format and version
 * - `#k3f9a2c1`    the id the phone made for this request, 8 to 36 letters, digits or dashes
 * - `lat,lon`      to five decimals, about a metre
 * - `D0`..`D5`     depth: none, ankle, knee, waist, chest, roof
 * - `P` `C` `E` `X` people, children, elderly, disabled
 * - `F`            flags: M medical, I injured, R rising, U can move up; `F-` for none
 * - `B`            battery percent, optional
 *
 * Under 70 characters, so it fits one SMS even in a 7-bit alphabet with room to spare. The
 * Android app implements the same format; `docs/production-architecture.md` is the reference.
 */

export const SOS_CODE_VERSION = 'VL1';
const ID = /^[A-Za-z0-9-]{8,36}$/;

export interface SosMessage {
  readonly id: string;
  readonly point: Point;
  readonly facts: SosFacts;
}

export function formatSosCode(message: SosMessage): string {
  const { id, point, facts } = message;
  const flags =
    (facts.medical ? 'M' : '') + (facts.injured ? 'I' : '') + (facts.rising ? 'R' : '') + (facts.canMoveUp ? 'U' : '');
  return [
    SOS_CODE_VERSION,
    `#${id}`,
    `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`,
    `D${String(SOS_DEPTHS.indexOf(facts.depth))}`,
    `P${String(facts.people)}`,
    `C${String(facts.children)}`,
    `E${String(facts.elderly)}`,
    `X${String(facts.disabled)}`,
    `F${flags === '' ? '-' : flags}`,
    ...(facts.batteryPercent === undefined ? [] : [`B${String(facts.batteryPercent)}`]),
  ].join(' ');
}

/**
 * Reads an SOS code out of a message. Text around it is ignored, because SMS apps and
 * relays sometimes add a prefix. Returns a reason instead of throwing, as a gateway must
 * answer every message.
 */
export function parseSosCode(text: string): { ok: true; message: SosMessage } | { ok: false; reason: string } {
  const tokens = text.trim().split(/\s+/);
  const start = tokens.findIndex((token) => token.toUpperCase() === SOS_CODE_VERSION);
  if (start < 0) return { ok: false, reason: `No ${SOS_CODE_VERSION} code in the message` };
  const parts = tokens.slice(start + 1);
  const idToken = parts[0];
  if (idToken?.startsWith('#') !== true || !ID.test(idToken.slice(1))) return { ok: false, reason: 'The request id is missing or malformed' };
  const [latText, lonText] = (parts[1] ?? '').split(',');
  const lat = Number(latText);
  const lon = Number(lonText);
  if (latText === undefined || lonText === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { ok: false, reason: 'The location is missing or malformed' };
  }
  const fields = new Map<string, string>();
  for (const token of parts.slice(2)) {
    const key = token.charAt(0).toUpperCase();
    if (fields.has(key)) return { ok: false, reason: `Field ${key} appears twice` };
    fields.set(key, token.slice(1));
  }
  const number = (key: string, fallback?: number): number | undefined => {
    const raw = fields.get(key);
    if (raw === undefined) return fallback;
    return /^\d{1,3}$/.test(raw) ? Number(raw) : Number.NaN;
  };
  const depthIndex = number('D');
  const depth = depthIndex === undefined ? undefined : SOS_DEPTHS[depthIndex];
  if (depth === undefined) return { ok: false, reason: 'The depth must be D0 to D5' };
  const people = number('P', 1) ?? 1;
  const children = number('C', 0) ?? 0;
  const elderly = number('E', 0) ?? 0;
  const disabled = number('X', 0) ?? 0;
  const battery = number('B');
  if ([people, children, elderly, disabled].some((n) => Number.isNaN(n)) || (battery !== undefined && (Number.isNaN(battery) || battery > 100))) {
    return { ok: false, reason: 'A count is not a number' };
  }
  if (people < 1 || children + elderly + disabled > people) return { ok: false, reason: 'The people counts do not add up' };
  const flags = (fields.get('F') ?? '-').toUpperCase();
  if (!/^(-|[MIRU]{1,4})$/.test(flags)) return { ok: false, reason: 'Flags must be letters from MIRU, or -' };
  return {
    ok: true,
    message: {
      id: idToken.slice(1),
      point: { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 },
      facts: {
        depth,
        people,
        children,
        elderly,
        disabled,
        medical: flags.includes('M'),
        injured: flags.includes('I'),
        rising: flags.includes('R'),
        canMoveUp: flags.includes('U'),
        ...(battery === undefined ? {} : { batteryPercent: battery }),
      },
    },
  };
}

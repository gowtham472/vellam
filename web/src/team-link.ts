import type { SosDepth, SosForRescuer } from '../../engine/src/core/triage.ts';
import { PRIORITY_LABEL, type Priority } from '../../engine/src/core/triage.ts';

/**
 * The link a ward officer shares with a rescue team. Everything the team needs travels in
 * the link itself, after `#/team/`: the team's name and token, and each request's place,
 * priority and people. The page renders from the link alone, so a team whose phone has
 * opened Vellam once can follow it with no network; the shared message also lists each
 * place in plain text, readable in any SMS app without Vellam at all.
 */

export interface TeamStop {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly priority: Priority;
  readonly depth: SosDepth;
  readonly people: number;
  readonly children: number;
  readonly elderly: number;
  readonly disabled: number;
  readonly rising: boolean;
  readonly medical: boolean;
  readonly injured: boolean;
  readonly canMoveUp: boolean;
  readonly contact?: string;
}

export interface TeamJob {
  readonly team: string;
  readonly token: string;
  readonly assignedAt: string;
  readonly api: string;
  readonly stops: readonly TeamStop[];
}

/** Version 1: a compact array per stop keeps the link short enough for an SMS. */
type Packed = [1, string, string, string, string, (string | number)[][]];

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(code: string): string {
  const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

const DEPTHS: readonly SosDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST', 'CHEST', 'ROOF'];
const PRIORITY_ORDER: readonly Priority[] = ['P1', 'P2', 'P3', 'P4'];

export function stopsFrom(requests: readonly SosForRescuer[]): TeamStop[] {
  return requests.map((request) => ({
    id: request.id,
    lat: request.point.lat,
    lon: request.point.lon,
    priority: request.triage.priority,
    depth: request.facts.depth,
    people: request.facts.people,
    children: request.facts.children,
    elderly: request.facts.elderly,
    disabled: request.facts.disabled,
    rising: request.facts.rising,
    medical: request.facts.medical,
    injured: request.facts.injured,
    canMoveUp: request.facts.canMoveUp,
    ...(request.contact === undefined ? {} : { contact: request.contact }),
  }));
}

export function encodeJob(job: TeamJob): string {
  const flags = (stop: TeamStop) => (stop.rising ? 1 : 0) | (stop.medical ? 2 : 0) | (stop.injured ? 4 : 0) | (stop.canMoveUp ? 8 : 0);
  const packed: Packed = [
    1,
    job.team,
    job.token,
    job.assignedAt,
    job.api,
    job.stops.map((stop) => [
      stop.id,
      Math.round(stop.lat * 1e5),
      Math.round(stop.lon * 1e5),
      PRIORITY_ORDER.indexOf(stop.priority),
      DEPTHS.indexOf(stop.depth),
      stop.people,
      stop.children,
      stop.elderly,
      stop.disabled,
      flags(stop),
      stop.contact ?? '',
    ]),
  ];
  return base64url(JSON.stringify(packed));
}

export function decodeJob(code: string): TeamJob | undefined {
  try {
    const packed = JSON.parse(fromBase64url(code)) as Packed;
    if (!Array.isArray(packed) || packed[0] !== 1) return undefined;
    const [, team, token, assignedAt, api, rows] = packed;
    return {
      team,
      token,
      assignedAt,
      api,
      stops: rows.map((row) => {
        const [id, lat, lon, priority, depth, people, children, elderly, disabled, flags, contact] = row as [string, number, number, number, number, number, number, number, number, number, string];
        return {
          id,
          lat: lat / 1e5,
          lon: lon / 1e5,
          priority: PRIORITY_ORDER[priority] ?? 'P4',
          depth: DEPTHS[depth] ?? 'NONE',
          people,
          children,
          elderly,
          disabled,
          rising: (flags & 1) !== 0,
          medical: (flags & 2) !== 0,
          injured: (flags & 4) !== 0,
          canMoveUp: (flags & 8) !== 0,
          ...(contact === '' ? {} : { contact }),
        };
      }),
    };
  } catch {
    return undefined;
  }
}

export function jobLink(job: TeamJob): string {
  return `${location.origin}${location.pathname}#/team/${encodeJob(job)}`;
}

const DEPTH_WORD: Record<SosDepth, string> = { NONE: 'dry inside', ANKLE: 'ankle', KNEE: 'knee', WAIST: 'waist', CHEST: 'chest', ROOF: 'on roof' };

export function stopSummary(stop: TeamStop): string {
  const who = [stop.children > 0 ? `${String(stop.children)} child` : '', stop.elderly > 0 ? `${String(stop.elderly)} elderly` : '', stop.disabled > 0 ? `${String(stop.disabled)} disabled` : '']
    .filter((part) => part !== '')
    .join(', ');
  const flags = [stop.rising ? 'rising' : '', stop.medical ? 'medical' : '', stop.injured ? 'injured' : '', stop.canMoveUp ? '' : 'cannot move up'].filter((part) => part !== '').join(', ');
  return `${stop.priority} ${DEPTH_WORD[stop.depth]}, ${String(stop.people)} ppl${who === '' ? '' : ` (${who})`}${flags === '' ? '' : `, ${flags}`}`;
}

/**
 * The message the officer sends: every stop readable as plain text with its coordinates,
 * then the link. A team with no data can still navigate from the coordinates.
 */
export function jobMessage(job: TeamJob): string {
  return [
    `VELLAM RESCUE: ${job.team}, ${String(job.stops.length)} stop${job.stops.length === 1 ? '' : 's'}`,
    ...job.stops.map((stop, index) => `${String(index + 1)}. ${stopSummary(stop)} @ ${stop.lat.toFixed(5)},${stop.lon.toFixed(5)}${stop.contact === undefined ? '' : ` tel ${stop.contact}`}`),
    `Open: ${jobLink(job)}`,
  ].join('\n');
}

export function priorityLabel(priority: Priority): string {
  return PRIORITY_LABEL[priority];
}

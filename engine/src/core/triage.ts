import type { Point } from './types.ts';

/**
 * Rescue triage for an SOS. People in danger describe facts, never a priority: asked to pick
 * one, everyone picks the worst, and the rescue queue stops meaning anything. The priority is
 * computed here from those facts, on the server, the same way for every request.
 *
 * The scale is deliberately not LOW / WATCH / HIGH / SEVERE. Those describe a forecast for a
 * place; this describes people who need help now, and a rescuer must never confuse the two.
 *
 * The weights are judgements made to be read and argued with. Every point added is named in
 * `reasons`, so a ward officer can see why a request sits where it does.
 */

/** How deep the water is where the people are. Deeper than the report scale, to tell when people are cut off. */
export type SosDepth = 'NONE' | 'ANKLE' | 'KNEE' | 'WAIST' | 'CHEST' | 'ROOF';
export const SOS_DEPTHS: readonly SosDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST', 'CHEST', 'ROOF'];

export interface SosFacts {
  readonly depth: SosDepth;
  /** The water is still rising. */
  readonly rising: boolean;
  /** Everyone at the place, the sender included. */
  readonly people: number;
  readonly children: number;
  readonly elderly: number;
  readonly disabled: number;
  /** Someone needs medicine, oxygen, dialysis or other care that cannot wait, or is pregnant. */
  readonly medical: boolean;
  readonly injured: boolean;
  /** They can reach an upper floor or a roof. */
  readonly canMoveUp: boolean;
  /** The sender's battery, when the phone reports it: a low one means contact may soon be lost. */
  readonly batteryPercent?: number;
}

/** P1 life-threatening, P2 urgent, P3 needs help, P4 stable. */
export type Priority = 'P1' | 'P2' | 'P3' | 'P4';
export const PRIORITIES: readonly Priority[] = ['P1', 'P2', 'P3', 'P4'];

export const PRIORITY_LABEL: Record<Priority, string> = {
  P1: 'Life-threatening',
  P2: 'Urgent',
  P3: 'Needs help',
  P4: 'Stable',
};

export interface Triage {
  readonly priority: Priority;
  readonly score: number;
  readonly reasons: readonly string[];
}

const DEPTH_POINTS: Record<SosDepth, number> = { NONE: 0, ANKLE: 1, KNEE: 2, WAIST: 4, CHEST: 6, ROOF: 9 };
const DEPTH_WORDS: Record<SosDepth, string> = {
  NONE: 'no water inside',
  ANKLE: 'ankle-deep water',
  KNEE: 'knee-deep water',
  WAIST: 'waist-deep water',
  CHEST: 'chest-deep water',
  ROOF: 'trapped on a roof or water above head height',
};

export const P1_SCORE = 9;
export const P2_SCORE = 6;
export const P3_SCORE = 3;
export const LOW_BATTERY_PERCENT = 15;
export const LARGE_GROUP = 6;
export const MAX_PEOPLE = 200;

function atLeast(depth: SosDepth, floor: SosDepth): boolean {
  return SOS_DEPTHS.indexOf(depth) >= SOS_DEPTHS.indexOf(floor);
}

/**
 * Scores the facts. Some combinations are P1 whatever the score, because a sum can hide
 * the one fact that decides survival: people on a roof, chest-deep water with someone who
 * cannot stand in it, or a medical need once the water is waist-deep.
 */
export function triage(facts: SosFacts): Triage {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string): void => {
    if (points === 0) return;
    score += points;
    reasons.push(`+${String(points)} ${reason}`);
  };

  add(DEPTH_POINTS[facts.depth], DEPTH_WORDS[facts.depth]);
  if (facts.rising) add(2, 'water still rising');
  if (!facts.canMoveUp && atLeast(facts.depth, 'KNEE')) add(2, 'cannot move to a higher floor');
  if (facts.elderly > 0) add(3, `${String(facts.elderly)} elderly`);
  if (facts.disabled > 0) add(3, `${String(facts.disabled)} with a disability`);
  if (facts.children > 0) add(2, facts.children === 1 ? '1 child' : `${String(facts.children)} children`);
  if (facts.medical) add(4, 'urgent medical need');
  if (facts.injured) add(4, 'someone injured');
  if (facts.people >= LARGE_GROUP) add(1, `${String(facts.people)} people`);
  if (facts.batteryPercent !== undefined && facts.batteryPercent <= LOW_BATTERY_PERCENT) add(1, `battery at ${String(facts.batteryPercent)}%`);

  const vulnerable = facts.children + facts.elderly + facts.disabled > 0;
  const override =
    facts.depth === 'ROOF'
      ? 'P1: trapped on a roof or above head height'
      : atLeast(facts.depth, 'CHEST') && vulnerable
        ? 'P1: chest-deep water with a child, elderly or disabled person'
        : atLeast(facts.depth, 'WAIST') && (facts.medical || facts.injured)
          ? 'P1: waist-deep water with an injury or medical need'
          : undefined;
  if (override !== undefined) reasons.push(override);

  const priority: Priority =
    override !== undefined || score >= P1_SCORE ? 'P1' : score >= P2_SCORE ? 'P2' : score >= P3_SCORE ? 'P3' : 'P4';
  return { priority, score, reasons };
}

function count(value: unknown, field: string, max: number): number {
  const n = Number(value ?? 0);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new RangeError(`${field} must be a whole number from 0 to ${String(max)}`);
  return n;
}

function flag(value: unknown, field: string): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') throw new RangeError(`${field} must be true or false`);
  return value;
}

/** Reads facts sent by a client, rejecting anything inconsistent. Throws RangeError with a message fit to show. */
export function readSosFacts(source: Record<string, unknown>): SosFacts {
  const depth = source['depth'];
  if (typeof depth !== 'string' || !SOS_DEPTHS.includes(depth as SosDepth)) {
    throw new RangeError(`depth must be one of ${SOS_DEPTHS.join(', ')}`);
  }
  const people = count(source['people'] ?? 1, 'people', MAX_PEOPLE);
  if (people < 1) throw new RangeError('people must be at least 1');
  const children = count(source['children'], 'children', MAX_PEOPLE);
  const elderly = count(source['elderly'], 'elderly', MAX_PEOPLE);
  const disabled = count(source['disabled'], 'disabled', MAX_PEOPLE);
  if (children + elderly + disabled > people) throw new RangeError('children, elderly and disabled cannot add up to more than people');
  const battery = source['batteryPercent'];
  const batteryPercent = battery === undefined || battery === null ? undefined : count(battery, 'batteryPercent', 100);
  return {
    depth: depth as SosDepth,
    rising: flag(source['rising'], 'rising'),
    people,
    children,
    elderly,
    disabled,
    medical: flag(source['medical'], 'medical'),
    injured: flag(source['injured'], 'injured'),
    canMoveUp: source['canMoveUp'] === undefined ? true : flag(source['canMoveUp'], 'canMoveUp'),
    ...(batteryPercent === undefined ? {} : { batteryPercent }),
  };
}

/** Where a request stands. A rescuer moves it forward; the sender can only cancel it. */
export type SosStatus = 'OPEN' | 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESCUED' | 'CLOSED';
export const SOS_STATUSES: readonly SosStatus[] = ['OPEN', 'ACKNOWLEDGED', 'EN_ROUTE', 'RESCUED', 'CLOSED'];

/**
 * APP from the Vellam app online, SMS through the SMS gateway, RELAY when another phone
 * carried it, LORA when a mesh gateway heard it over the radio.
 */
export type SosChannel = 'APP' | 'SMS' | 'RELAY' | 'LORA';

/** The radio path of a request heard on the LoRa mesh, for rescuers to judge how reachable the sender is. */
export interface RadioPath {
  readonly gatewayId: string;
  /** The Meshtastic node that sent it, such as `!a1b2c3d4`. */
  readonly node: string;
  /** Signal strength at the gateway, dBm. */
  readonly rssi?: number;
  /** Signal-to-noise ratio at the gateway, dB. */
  readonly snr?: number;
  /** Mesh hops between the sender and the gateway. */
  readonly hops?: number;
  readonly at: string;
}

export interface SosRecord {
  /** Made by the sender's phone, so the same request arriving by several channels is one request. */
  readonly id: string;
  readonly point: Point;
  readonly facts: SosFacts;
  readonly triage: Triage;
  readonly channel: SosChannel;
  readonly status: SosStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Whoever holds this can update or cancel the request: the app that created it. */
  readonly token: string;
  /** A phone number to call back, from the SMS it came in or given by the sender. */
  readonly contact?: string;
  /** The mesh node that sent it, the proof a later mesh message is from the same sender. */
  readonly meshNode?: string;
  /** How the latest copy arrived over the mesh. */
  readonly radio?: RadioPath;
  /** A rescuer's note to the sender, such as "team of 4 with boat, 20 minutes". */
  readonly note?: string;
  /** The rescue team the ward assigned, and the token its shared link carries. */
  readonly team?: TeamAssignment;
  /** Counts updates, so a client can tell a newer answer from an older one. */
  readonly revision: number;
}

/**
 * A rescue team sent to one or more requests. The token travels in the link the ward shares
 * with the team, so the team can mark requests rescued without a ward key.
 */
export interface TeamAssignment {
  readonly name: string;
  readonly token: string;
  readonly assignedAt: string;
}

/** A status can only move forward, except that any open request can be closed. */
export function canMove(from: SosStatus, to: SosStatus): boolean {
  if (from === 'RESCUED' || from === 'CLOSED') return false;
  return to === 'CLOSED' || SOS_STATUSES.indexOf(to) > SOS_STATUSES.indexOf(from);
}

/** What a rescuer sees: everything except the sender's token. */
export type SosForRescuer = Omit<SosRecord, 'token'> & { readonly minutesWaiting: number; readonly distanceMetres?: number };

export interface SosQueue {
  readonly requests: readonly SosForRescuer[];
  readonly totals: Record<Priority, number> & { readonly people: number; readonly vulnerable: number };
}

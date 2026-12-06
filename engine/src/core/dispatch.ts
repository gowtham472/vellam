import { distanceMetres } from './geo.ts';
import { PRIORITIES, type Priority, type SosForRescuer } from './triage.ts';
import type { Point } from './types.ts';

/**
 * Groups open rescue requests so one team can take several at once.
 *
 * When requests arrive faster than teams can be sent, a ward officer should not assign them
 * one by one. Requests close together become one job, as long as the people in it fit one
 * team's trip. Groups are formed most urgent first: each group starts from the most urgent,
 * longest-waiting request not yet grouped, so grouping never makes a P1 wait behind a P3.
 *
 * Both limits are judgements, named so they can be changed per ward and per kind of team.
 */

/** Requests this close to the group's first request join it: a few minutes by boat or on foot in water. */
export const GROUP_RADIUS_METRES = 600;
/** People one team can take out in one trip, roughly an inflatable rescue boat with its crew. */
export const TEAM_CAPACITY = 12;

export interface DispatchGroup {
  /** Stable while its first request is unassigned: `G-` and that request's id. */
  readonly id: string;
  /** The most urgent priority in the group. */
  readonly priority: Priority;
  /** Requests in the order a team should reach them: the first, then the rest nearest first. */
  readonly requestIds: readonly string[];
  readonly centre: Point;
  readonly people: number;
  readonly vulnerable: number;
  /** The farthest request from the group's first, in metres. */
  readonly spreadMetres: number;
  /** How long the group's longest-waiting request has waited. */
  readonly oldestMinutes: number;
}

export interface GroupOptions {
  readonly radiusMetres?: number;
  readonly capacity?: number;
}

function urgency(a: SosForRescuer, b: SosForRescuer): number {
  return PRIORITIES.indexOf(a.triage.priority) - PRIORITIES.indexOf(b.triage.priority) || b.minutesWaiting - a.minutesWaiting;
}

/**
 * Groups the requests that still need a team: open or acknowledged, with no team assigned.
 * A request larger than one trip forms a group of its own; the console then shows it needs
 * more than one team.
 */
export function groupRequests(requests: readonly SosForRescuer[], options: GroupOptions = {}): DispatchGroup[] {
  const radius = options.radiusMetres ?? GROUP_RADIUS_METRES;
  const capacity = options.capacity ?? TEAM_CAPACITY;
  const waiting = requests.filter((request) => (request.status === 'OPEN' || request.status === 'ACKNOWLEDGED') && request.team === undefined).sort(urgency);
  const taken = new Set<string>();
  const groups: DispatchGroup[] = [];
  for (const seed of waiting) {
    if (taken.has(seed.id)) continue;
    taken.add(seed.id);
    const members = [seed];
    let people = seed.facts.people;
    const nearby = waiting
      .filter((other) => !taken.has(other.id))
      .map((other) => ({ other, metres: distanceMetres(seed.point, other.point) }))
      .filter(({ metres }) => metres <= radius)
      .sort((a, b) => a.metres - b.metres);
    for (const { other } of nearby) {
      if (people + other.facts.people > capacity) continue;
      taken.add(other.id);
      members.push(other);
      people += other.facts.people;
    }
    const centre = {
      lat: Math.round((members.reduce((sum, m) => sum + m.point.lat, 0) / members.length) * 1e5) / 1e5,
      lon: Math.round((members.reduce((sum, m) => sum + m.point.lon, 0) / members.length) * 1e5) / 1e5,
    };
    groups.push({
      id: `G-${seed.id}`,
      priority: [...members].sort(urgency)[0]?.triage.priority ?? seed.triage.priority,
      requestIds: members.map((member) => member.id),
      centre,
      people,
      vulnerable: members.reduce((sum, m) => sum + m.facts.children + m.facts.elderly + m.facts.disabled, 0),
      spreadMetres: Math.round(Math.max(0, ...members.map((member) => distanceMetres(seed.point, member.point)))),
      oldestMinutes: Math.max(...members.map((member) => member.minutesWaiting)),
    });
  }
  return groups;
}

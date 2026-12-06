/**
 * SOS requests from people already in water, and the queue rescuers work from.
 *
 * A request carries facts, not a priority (see core/triage.ts). It arrives by whichever
 * channel still works: the app online, an SMS through the gateway, or relayed by another
 * phone. All three carry the id the sender's phone made, so the second copy of a request is
 * recognised and does nothing.
 *
 * What is kept: the place, the counts and flags, and a phone number only when the sender
 * texted or gave one. No names. Requests expire from storage 7 days after the last change.
 * The rescuer queue shows phone numbers and the homes of vulnerable people, so it sits
 * behind the ward key today and must move to per-person accounts before production
 * (docs/production-architecture.md, "Identity").
 */
import { distanceMetres } from '../core/geo.ts';
import { parseSosCode } from '../core/sos-code.ts';
import {
  canMove,
  PRIORITIES,
  PRIORITY_LABEL,
  readSosFacts,
  SOS_STATUSES,
  triage,
  type Priority,
  type SosChannel,
  type RadioPath,
  type SosFacts,
  type SosForRescuer,
  type SosQueue,
  type SosRecord,
  type TeamAssignment,
  type SosStatus,
} from '../core/triage.ts';
import type { Point } from '../core/types.ts';
import { fieldsOf, HttpError, readPoint } from '../api/http.ts';
import { sameSecret } from '../api/secrets.ts';
import type { ServiceDependencies } from '../ports.ts';
import { GROUP_RADIUS_METRES, groupRequests, TEAM_CAPACITY, type DispatchGroup } from '../core/dispatch.ts';

export type { SosForRescuer, SosQueue };

const ID = /^[A-Za-z0-9-]{8,36}$/;
const PHONE = /^\+?\d{10,15}$/;
const MAX_LISTED = 1000;
const DEFAULT_RADIUS_METRES = 10_000;
const MAX_NOTE = 280;

/** What the sender's app sees about its own request. */
export interface SosReceipt {
  readonly id: string;
  readonly priority: Priority;
  readonly priorityLabel: string;
  readonly status: SosStatus;
  readonly updatedAt: string;
  readonly revision: number;
  readonly note?: string;
  /** Returned only when the request is created, to the phone that created it. */
  readonly token?: string;
}


function receipt(record: SosRecord, withToken: boolean): SosReceipt {
  return {
    id: record.id,
    priority: record.triage.priority,
    priorityLabel: PRIORITY_LABEL[record.triage.priority],
    status: record.status,
    updatedAt: record.updatedAt,
    revision: record.revision,
    ...(record.note === undefined ? {} : { note: record.note }),
    ...(withToken ? { token: record.token } : {}),
  };
}

function readFacts(fields: Record<string, unknown>): SosFacts {
  try {
    return readSosFacts(fields);
  } catch (error) {
    if (error instanceof RangeError) throw new HttpError(400, error.message);
    throw error;
  }
}

export interface Incoming {
  readonly id: string;
  readonly point: Point;
  readonly facts: SosFacts;
  readonly channel: SosChannel;
  readonly contact?: string;
  readonly meshNode?: string;
  readonly radio?: RadioPath;
}

/** What proves a copy comes from the original sender: the app's token, the SMS number, or the mesh node. */
export interface SenderProof {
  readonly token?: string;
  readonly contact?: string;
  readonly meshNode?: string;
}

/**
 * Creates the request, or updates it when the caller proves it is the sender. A copy
 * without proof, such as a retry or a relayed packet, changes nothing and gets the current
 * receipt back.
 */
export async function upsert(deps: ServiceDependencies, incoming: Incoming, proof: SenderProof): Promise<{ record: SosRecord; created: boolean }> {
  const now = deps.now().toISOString();
  const existing = await deps.repository.getSos(incoming.id);
  if (existing === undefined) {
    const record: SosRecord = {
      id: incoming.id,
      point: incoming.point,
      facts: incoming.facts,
      triage: triage(incoming.facts),
      channel: incoming.channel,
      status: 'OPEN',
      createdAt: now,
      updatedAt: now,
      token: deps.newId(),
      revision: 1,
      ...(incoming.contact === undefined ? {} : { contact: incoming.contact }),
      ...(incoming.meshNode === undefined ? {} : { meshNode: incoming.meshNode }),
      ...(incoming.radio === undefined ? {} : { radio: incoming.radio }),
    };
    await deps.repository.saveSos(record);
    return { record, created: true };
  }
  const isSender =
    (proof.token !== undefined && sameSecret(proof.token, existing.token)) ||
    (proof.contact !== undefined && existing.contact !== undefined && proof.contact === existing.contact) ||
    (proof.meshNode !== undefined && existing.meshNode !== undefined && proof.meshNode === existing.meshNode);
  if (!isSender) return { record: existing, created: false };
  if (existing.status === 'RESCUED' || existing.status === 'CLOSED') {
    throw new HttpError(409, 'This request is closed. If you need help again, send a new SOS.');
  }
  const record: SosRecord = {
    ...existing,
    point: incoming.point,
    facts: incoming.facts,
    triage: triage(incoming.facts),
    updatedAt: now,
    revision: existing.revision + 1,
    ...(incoming.radio === undefined ? {} : { radio: incoming.radio }),
  };
  await deps.repository.saveSos(record);
  return { record, created: false };
}

/** POST /sos from the app, or from a phone relaying another phone's request. */
export async function createSos(deps: ServiceDependencies, body: unknown): Promise<SosReceipt> {
  const fields = fieldsOf(body);
  const id = fields['id'];
  if (typeof id !== 'string' || !ID.test(id)) throw new HttpError(400, 'id must be 8 to 36 letters, digits or dashes, made by the app');
  const contact = fields['contact'];
  if (contact !== undefined && (typeof contact !== 'string' || !PHONE.test(contact))) throw new HttpError(400, 'contact must be a phone number');
  const channel: SosChannel = fields['relayed'] === true ? 'RELAY' : 'APP';
  const token = typeof fields['token'] === 'string' ? fields['token'] : undefined;
  const { record, created } = await upsert(
    deps,
    { id, point: readPoint(fields), facts: readFacts(fields), channel, ...(typeof contact === 'string' ? { contact } : {}) },
    token === undefined ? {} : { token },
  );
  // A relaying phone is not the sender and never receives the token.
  return receipt(record, created && channel === 'APP');
}

export interface SmsReply {
  readonly reply: string;
  readonly accepted: boolean;
}

/**
 * POST /sos/sms, called by the SMS gateway for each inbound text. It always answers with a
 * reply for the gateway to text back, because the person on the other end may have no
 * other way to learn whether their message landed.
 */
export async function receiveSms(deps: ServiceDependencies, gatewayKey: string | undefined, body: unknown): Promise<SmsReply> {
  const expected = await deps.smsGatewayKey?.();
  if (expected === undefined || expected === '') throw new HttpError(503, 'No SMS gateway is set up on this deployment');
  if (gatewayKey === undefined || !sameSecret(gatewayKey, expected)) throw new HttpError(401, 'The gateway key is not correct');
  const fields = fieldsOf(body);
  const from = typeof fields['from'] === 'string' ? fields['from'].replace(/[\s-]/g, '') : undefined;
  const text = typeof fields['text'] === 'string' ? fields['text'] : '';
  const parsed = parseSosCode(text);
  if (!parsed.ok) {
    return {
      accepted: false,
      reply: `Vellam could not read this SOS (${parsed.reason}). Send it again from the Vellam app, or call 112.`,
    };
  }
  let point: Point;
  try {
    point = readPoint(parsed.message.point as unknown as Record<string, unknown>);
  } catch {
    return { accepted: false, reply: 'Vellam could not read the location in this SOS. Call 112.' };
  }
  const contact = from !== undefined && PHONE.test(from) ? from : undefined;
  const { record } = await upsert(
    deps,
    { id: parsed.message.id, point, facts: parsed.message.facts, channel: 'SMS', ...(contact === undefined ? {} : { contact }) },
    contact === undefined ? {} : { contact },
  );
  return {
    accepted: true,
    reply: `Vellam received your SOS (${record.triage.priority} ${PRIORITY_LABEL[record.triage.priority]}). Rescue teams can see it. Keep your phone on and save battery. Call 112 if you can.`,
  };
}

async function heldSos(deps: ServiceDependencies, id: string, token: string | undefined): Promise<SosRecord> {
  const record = await deps.repository.getSos(id);
  if (record === undefined) throw new HttpError(404, 'No such SOS');
  if (token === undefined || !sameSecret(token, record.token)) throw new HttpError(403, 'This token is not valid for this SOS');
  return record;
}

/** GET /sos/{id} with the sender's token: how their request stands. */
export async function sosReceipt(deps: ServiceDependencies, id: string, token: string | undefined): Promise<SosReceipt> {
  return receipt(await heldSos(deps, id, token), false);
}

/** POST /sos/{id}/cancel by the sender, when they are safe or someone else reached them. */
export async function cancelSos(deps: ServiceDependencies, id: string, body: unknown): Promise<SosReceipt> {
  const token = fieldsOf(body)['token'];
  const record = await heldSos(deps, id, typeof token === 'string' ? token : undefined);
  if (!canMove(record.status, 'CLOSED')) return receipt(record, false);
  const closed: SosRecord = { ...record, status: 'CLOSED', note: 'Cancelled by the sender', updatedAt: deps.now().toISOString(), revision: record.revision + 1 };
  await deps.repository.saveSos(closed);
  return receipt(closed, false);
}

/**
 * GET /sos for rescuers: open requests, most urgent first and, within a priority, longest
 * waiting first. With `lat` and `lon` only those within `radius` metres are listed.
 */
export async function sosQueue(deps: ServiceDependencies, query: Record<string, string | undefined>): Promise<SosQueue> {
  const centre = query['lat'] === undefined ? undefined : readPoint(query);
  const radius = Math.min(Number(query['radius'] ?? DEFAULT_RADIUS_METRES) || DEFAULT_RADIUS_METRES, 50_000);
  const all = query['all'] === 'true';
  const now = deps.now().getTime();
  const requests = (await deps.repository.listSos(MAX_LISTED))
    .filter((record) => all || (record.status !== 'RESCUED' && record.status !== 'CLOSED'))
    .map((record): SosForRescuer => {
      const { token: _token, ...rest } = record;
      const away = centre === undefined ? undefined : Math.round(distanceMetres(centre, record.point));
      return { ...rest, minutesWaiting: Math.round((now - Date.parse(record.createdAt)) / 60_000), ...(away === undefined ? {} : { distanceMetres: away }) };
    })
    .filter((record) => record.distanceMetres === undefined || record.distanceMetres <= radius)
    .sort(
      (a, b) =>
        PRIORITIES.indexOf(a.triage.priority) - PRIORITIES.indexOf(b.triage.priority) || a.createdAt.localeCompare(b.createdAt),
    );
  const totals = { P1: 0, P2: 0, P3: 0, P4: 0, people: 0, vulnerable: 0 };
  for (const request of requests) {
    totals[request.triage.priority] += 1;
    totals.people += request.facts.people;
    totals.vulnerable += request.facts.children + request.facts.elderly + request.facts.disabled;
  }
  return { requests, totals };
}

/** POST /sos/{id}/status by a rescuer: move the request forward and leave a note for the sender. */
function forRescuer(deps: ServiceDependencies, record: SosRecord): SosForRescuer {
  const { token: _token, ...rest } = record;
  return { ...rest, minutesWaiting: Math.round((deps.now().getTime() - Date.parse(record.createdAt)) / 60_000) };
}

/**
 * POST /sos/{id}/status: a ward officer moves a request forward and leaves a note for the
 * sender. With `teamToken`, the caller is the rescue team assigned to it instead, which may
 * only report itself on the way or the people rescued.
 */
export async function updateSosStatus(deps: ServiceDependencies, id: string, body: unknown, teamToken?: string): Promise<SosForRescuer> {
  const fields = fieldsOf(body);
  const status = fields['status'];
  if (typeof status !== 'string' || !SOS_STATUSES.includes(status as SosStatus)) {
    throw new HttpError(400, `status must be one of ${SOS_STATUSES.join(', ')}`);
  }
  const note = fields['note'];
  if (note !== undefined && (typeof note !== 'string' || note.length > MAX_NOTE)) throw new HttpError(400, `note must be text under ${String(MAX_NOTE)} characters`);
  const record = await deps.repository.getSos(id);
  if (record === undefined) throw new HttpError(404, 'No such SOS');
  if (teamToken !== undefined) {
    if (record.team === undefined || !sameSecret(teamToken, record.team.token)) throw new HttpError(403, 'This link is not valid for this request');
    if (status !== 'EN_ROUTE' && status !== 'RESCUED') throw new HttpError(403, 'A team can report itself on the way, or the people rescued');
  }
  // A team marking people rescued twice, from a retried offline update, is not an error.
  if (record.status === status) return forRescuer(deps, record);
  if (!canMove(record.status, status as SosStatus)) throw new HttpError(409, `A request that is ${record.status} cannot become ${status}`);
  const updated: SosRecord = {
    ...record,
    status: status as SosStatus,
    updatedAt: deps.now().toISOString(),
    revision: record.revision + 1,
    ...(typeof note === 'string' && note.trim() !== '' ? { note: note.trim() } : {}),
  };
  await deps.repository.saveSos(updated);
  return forRescuer(deps, updated);
}

/** GET /sos/groups: the open requests grouped into jobs for one team each, most urgent first. */
export async function sosGroups(deps: ServiceDependencies, query: Record<string, string | undefined>): Promise<{ groups: DispatchGroup[]; requests: readonly SosForRescuer[] }> {
  const queue = await sosQueue(deps, { ...query, all: 'false' });
  const radius = Number(query['radius'] ?? GROUP_RADIUS_METRES);
  const capacity = Number(query['capacity'] ?? TEAM_CAPACITY);
  const groups = groupRequests(queue.requests, {
    radiusMetres: Number.isFinite(radius) && radius > 0 ? Math.min(radius, 5000) : GROUP_RADIUS_METRES,
    capacity: Number.isFinite(capacity) && capacity > 0 ? Math.min(capacity, 200) : TEAM_CAPACITY,
  });
  return { groups, requests: queue.requests };
}

export interface Assignment {
  readonly team: TeamAssignment;
  readonly requests: readonly SosForRescuer[];
}

/**
 * POST /sos/assign: sends a named team to a set of requests. Each becomes acknowledged, with
 * a note to the sender naming the team, and carries the team's token, which the ward shares
 * with the team in a link.
 */
export async function assignTeam(deps: ServiceDependencies, body: unknown): Promise<Assignment> {
  const fields = fieldsOf(body);
  const ids = fields['ids'];
  const name = typeof fields['team'] === 'string' ? fields['team'].trim().slice(0, 60) : '';
  if (name === '') throw new HttpError(400, 'Name the team, such as "NDRF boat 2"');
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((id) => typeof id === 'string' && ID.test(id))) {
    throw new HttpError(400, 'ids must list 1 to 50 request ids');
  }
  const team: TeamAssignment = { name, token: deps.newId(), assignedAt: deps.now().toISOString() };
  const assigned: SosForRescuer[] = [];
  for (const id of ids as string[]) {
    const record = await deps.repository.getSos(id);
    if (record === undefined || record.status === 'RESCUED' || record.status === 'CLOSED') continue;
    const updated: SosRecord = {
      ...record,
      status: record.status === 'OPEN' ? 'ACKNOWLEDGED' : record.status,
      team,
      note: `${name} is assigned to you`,
      updatedAt: team.assignedAt,
      revision: record.revision + 1,
    };
    await deps.repository.saveSos(updated);
    assigned.push(forRescuer(deps, updated));
  }
  if (assigned.length === 0) throw new HttpError(409, 'None of these requests is still open');
  return { team, requests: assigned };
}

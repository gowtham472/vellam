import type { CheckIn, CheckInState } from '../core/types.ts';
import { ALERT_LEVELS, assessPlace, HttpError, readPoint, type ServiceDependencies } from './service.ts';

/**
 * Vulnerable-person check-ins. A family member or volunteer names the street where an
 * elderly, sick or disabled person lives, an email address for themselves and, optionally,
 * one for a backup contact. Nothing about the person is stored.
 *
 * Every three hours the street is assessed. When it first reaches HIGH the volunteer is
 * asked to confirm the person is safe. If nobody confirms by the next run, the backup
 * contact is told. When the risk passes the check-in resets and waits for the next storm.
 */

const MAX_CHECKINS = 500;
/** A prompt left unanswered this long is escalated. The job runs every three hours, so in practice at the next run. */
export const ESCALATE_AFTER_HOURS = 2;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readEmail(value: unknown, field: string): string {
  if (typeof value !== 'string' || !EMAIL.test(value) || value.length > 254) throw new HttpError(400, `Enter a valid email address for ${field}`);
  return value.trim();
}

function fieldsOf(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) throw new HttpError(400, 'Send a JSON object');
  return body as Record<string, unknown>;
}

export function volunteerTopic(id: string): string {
  return `CHECKIN#${id}`;
}

export function backupTopic(id: string): string {
  return `ESCALATE#${id}`;
}

export interface CheckInCreated {
  readonly id: string;
  /** Whoever holds this can mark the person safe or remove the check-in. It is shown once and sent in every prompt. */
  readonly token: string;
  readonly message: string;
}

export async function createCheckIn(deps: ServiceDependencies, body: unknown): Promise<CheckInCreated> {
  const fields = fieldsOf(body);
  const point = readPoint(fields);
  const volunteer = readEmail(fields['email'], 'yourself');
  const backup = fields['backupEmail'] === undefined || fields['backupEmail'] === '' ? undefined : readEmail(fields['backupEmail'], 'the backup contact');
  if (backup !== undefined && backup.toLowerCase() === volunteer.toLowerCase()) throw new HttpError(400, 'The backup contact must be someone else');
  if (deps.subscribeToTopics === undefined) throw new HttpError(503, 'Check-ins are not set up on this deployment');
  const id = deps.newId();
  const token = deps.newId();
  if (!(await deps.subscribeToTopics(volunteer, [volunteerTopic(id)]))) {
    throw new HttpError(409, 'This address already receives Vellam emails. Use another address for check-ins, or unsubscribe with the link in any Vellam email first.');
  }
  // A backup address already in use is not fatal: the check-in still works without escalation.
  const backedUp = backup !== undefined && (await deps.subscribeToTopics(backup, [backupTopic(id)]));
  const now = deps.now().toISOString();
  await deps.repository.saveCheckIn({ id, point, token, state: 'IDLE', since: now, hasBackup: backedUp, createdAt: now });
  return {
    id,
    token,
    message: [
      'Both addresses must confirm the subscription by email.',
      'When this street reaches HIGH risk you will be asked to confirm the person is safe.',
      backedUp
        ? 'If nobody confirms within a few hours, the backup contact will be told.'
        : backup === undefined
          ? 'No backup contact was given, so an unanswered prompt is not escalated.'
          : 'The backup address already receives Vellam emails, so an unanswered prompt is not escalated.',
    ].join(' '),
  };
}

async function heldCheckIn(deps: ServiceDependencies, id: string, body: unknown): Promise<CheckIn> {
  const token = fieldsOf(body)['token'];
  const checkIn = await deps.repository.getCheckIn(id);
  if (checkIn === undefined) throw new HttpError(404, 'This check-in does not exist or was removed');
  if (typeof token !== 'string' || token !== checkIn.token) throw new HttpError(403, 'This link is not valid for this check-in');
  return checkIn;
}

export async function markSafe(deps: ServiceDependencies, id: string, body: unknown): Promise<{ state: CheckInState; message: string }> {
  const checkIn = await heldCheckIn(deps, id, body);
  await deps.repository.saveCheckIn({ ...checkIn, state: 'SAFE', since: deps.now().toISOString() });
  return { state: 'SAFE', message: 'Thank you. The person is marked safe for this storm, and nobody else will be told.' };
}

export async function removeCheckIn(deps: ServiceDependencies, id: string, body: unknown): Promise<{ message: string }> {
  await heldCheckIn(deps, id, body);
  await deps.repository.deleteCheckIn(id);
  return { message: 'The check-in is removed. To stop the emails, use the unsubscribe link in any of them.' };
}

function hoursBetween(from: string, to: Date): number {
  return (to.getTime() - Date.parse(from)) / 3_600_000;
}

function safeLink(deps: ServiceDependencies, checkIn: CheckIn): string {
  return `${deps.publicUrl ?? ''}/#/safe/${checkIn.id}/${checkIn.token}`;
}

/** What one run does with one check-in, given the street's level now. */
export function nextState(checkIn: CheckIn, atRisk: boolean, now: Date): { state: CheckInState; prompt?: 'VOLUNTEER' | 'BACKUP' } {
  if (!atRisk) return { state: 'IDLE' };
  switch (checkIn.state) {
    case 'IDLE':
      return { state: 'PROMPTED', prompt: 'VOLUNTEER' };
    case 'PROMPTED':
      return hoursBetween(checkIn.since, now) >= ESCALATE_AFTER_HOURS
        ? { state: 'ESCALATED', ...(checkIn.hasBackup ? { prompt: 'BACKUP' as const } : {}) }
        : { state: 'PROMPTED' };
    default:
      return { state: checkIn.state };
  }
}

/** Runs after every live snapshot. A street that fails to assess is left as it was until the next run. */
export async function checkOnPeople(deps: ServiceDependencies): Promise<void> {
  for (const checkIn of await deps.repository.listCheckIns(MAX_CHECKINS)) {
    try {
      const assessment = await assessPlace(deps, checkIn.point);
      const now = deps.now();
      const next = nextState(checkIn, ALERT_LEVELS.includes(assessment.level), now);
      const peak = assessment.peak === undefined ? '' : ` The worst is expected from ${assessment.peak.start.replace('T', ' ')}.`;
      if (next.prompt === 'VOLUNTEER') {
        await deps.publishAlert?.(
          volunteerTopic(checkIn.id),
          `Vellam: please check on the person you look after (${assessment.level} flood risk)`,
          [
            `Their street is now at ${assessment.level} flood risk.${peak}`,
            '',
            'Please check that they are safe, and help them move to higher ground or upstairs if needed.',
            'When they are safe, confirm here so nobody else is alerted:',
            safeLink(deps, checkIn),
            '',
            'Helplines: 112 (emergency), 1070 (Tamil Nadu disaster control), 1078 (national disaster helpline).',
          ].join('\n'),
        );
      }
      if (next.prompt === 'BACKUP') {
        await deps.publishAlert?.(
          backupTopic(checkIn.id),
          `Vellam: urgent, nobody has confirmed a vulnerable person is safe (${assessment.level} risk)`,
          [
            `A street where a vulnerable person lives has been at ${assessment.level} flood risk for over ${String(ESCALATE_AFTER_HOURS)} hours, and the volunteer has not confirmed they are safe.${peak}`,
            '',
            `The street is at ${checkIn.point.lat.toFixed(5)}, ${checkIn.point.lon.toFixed(5)}: https://www.openstreetmap.org/?mlat=${String(checkIn.point.lat)}&mlon=${String(checkIn.point.lon)}#map=17/${String(checkIn.point.lat)}/${String(checkIn.point.lon)}`,
            '',
            'Please check on them or call 112. When they are safe, confirm here:',
            safeLink(deps, checkIn),
          ].join('\n'),
        );
      }
      if (next.state !== checkIn.state) await deps.repository.saveCheckIn({ ...checkIn, state: next.state, since: now.toISOString() });
    } catch (error) {
      console.error('A check-in could not be processed', { id: checkIn.id, error });
    }
    await deps.pause?.();
  }
}

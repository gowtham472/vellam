/** Experimental, single-writer ward desk. No cloud or phone dependencies. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readSosFacts, triage } from '../../src/core/triage.ts';

export const states = ['SAVED', 'SEEN', 'TEAM_CONFIRMED', 'DRILL_ENDED'] as const;
export interface Button { id: number; key: string; label: string }

export function packet(button: Button, sequence: number, kind: number): Buffer {
  const body = Buffer.alloc(10);
  body[0] = 1;
  body[1] = kind;
  body.writeUInt32BE(button.id, 2);
  body.writeUInt32BE(sequence, 6);
  const mac = createHmac('sha256', Buffer.from(button.key, 'hex')).update(body).digest();
  return Buffer.concat([body, mac.subarray(0, 16)]);
}

// A button does not supply current conditions. Never infer a dry home or a P4.
export function assessment(input: unknown) {
  if (!input || typeof input !== 'object') throw new RangeError('Missing observations');
  const fields = input as Record<string, unknown>;
  for (const k of ['rising', 'medical', 'injured', 'canMoveUp']) {
    if (typeof fields[k] !== 'boolean') throw new RangeError('Confirm every condition');
  }
  for (const k of ['people', 'children', 'elderly', 'disabled']) {
    if (!Number.isInteger(fields[k])) throw new RangeError('Confirm every count');
  }
  const facts = readSosFacts(fields);
  return { facts, ...triage(facts) };
}

export class Desk {
  private readonly db: DatabaseSync;
  private readonly buttons = new Map<number, Button>();

  constructor(path: string, buttons: Button[]) {
    const keys = new Set<string>();
    const labels = new Set<string>();
    for (const button of buttons) {
      if (!Number.isInteger(button.id) || button.id < 1 || button.id > 0xffffffff ||
          typeof button.key !== 'string' || !/^[0-9a-f]{64}$/.test(button.key) ||
          typeof button.label !== 'string' || !button.label.trim() ||
          this.buttons.has(button.id) || keys.has(button.key) || labels.has(button.label)) {
        throw new Error('Invalid drill button registration');
      }
      keys.add(button.key);
      labels.add(button.label);
      this.buttons.set(button.id, button);
    }
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS calls (
        device INTEGER NOT NULL, seq INTEGER NOT NULL,
        saved INTEGER NOT NULL, seen INTEGER, assigned INTEGER, ended INTEGER,
        state INTEGER NOT NULL DEFAULT 1, echo INTEGER NOT NULL DEFAULT 0,
        team TEXT, assessment TEXT, PRIMARY KEY(device, seq)
      ) STRICT;
    `);
  }

  // A duplicate asks for the current state. A separate one-way echo proves the
  // device got a particular reply. It must never create a call or elicit a reply.
  receive(frame: Buffer): Buffer | undefined {
    if (frame.length !== 26 || frame[0] !== 1) return;
    const kind = frame[1]!;
    const id = frame.readUInt32BE(2);
    const seq = frame.readUInt32BE(6);
    const button = this.buttons.get(id);
    if (!button || !seq || !timingSafeEqual(frame, packet(button, seq, kind))) return;
    if (kind >= 0x81 && kind <= 0x84) {
      const echo = kind - 0x80;
      this.db.prepare('UPDATE calls SET echo=? WHERE device=? AND seq=? AND echo<? AND state>=?')
        .run(echo, id, seq, echo, echo);
      return;
    }
    if (kind !== 0) return;
    // SQLite autocommit completes before constructing any receipt. One process
    // owns all state. Suppress unknown older counters, retain old known replies.
    this.db.prepare(`INSERT OR IGNORE INTO calls(device,seq,saved)
        SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM calls WHERE device=? AND seq>=?)`)
      .run(id, seq, Date.now(), id, seq);
    const row = this.db.prepare('SELECT state FROM calls WHERE device=? AND seq=?').get(id, seq);
    if (row) return packet(button, seq, Number(row.state));
  }

  list() {
    // Keep unknown conditions in the first review group with P1 without
    // labelling them P1. Within each group the oldest call comes first.
    return this.db.prepare(`SELECT * FROM calls ORDER BY ended IS NOT NULL,
      COALESCE(json_extract(assessment, '$.priority'), 'P1'), saved, device, seq`).all().map(row => ({
      ...row,
      label: this.buttons.get(Number(row.device))?.label ?? 'Retired device',
      assessment: row.assessment ? JSON.parse(String(row.assessment)) : null,
    }));
  }

  act(input: Record<string, unknown>): boolean {
    const { device, seq, action, team } = input;
    if (typeof device !== 'number' || typeof seq !== 'number') return false;
    const now = Date.now();
    if (action === 'seen') {
      return this.db.prepare('UPDATE calls SET state=2, seen=? WHERE device=? AND seq=? AND state=1')
        .run(now, device, seq).changes === 1;
    }
    if (action === 'assess') {
      const result = assessment(input.facts);
      return this.db.prepare('UPDATE calls SET assessment=? WHERE device=? AND seq=? AND state IN (2,3)')
        .run(JSON.stringify(result), device, seq).changes === 1;
    }
    if (action === 'team' && typeof team === 'string' && /^[a-zA-Z0-9-]{2,16}$/.test(team)) {
      return this.db.prepare('UPDATE calls SET state=3, assigned=?, team=? WHERE device=? AND seq=? AND state=2')
        .run(now, team, device, seq).changes === 1;
    }
    if (action === 'end') {
      return this.db.prepare('UPDATE calls SET state=4, ended=? WHERE device=? AND seq=? AND state IN (2,3)')
        .run(now, device, seq).changes === 1;
    }
    return false;
  }

  close() { this.db.close(); }
}

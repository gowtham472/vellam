import { describe, expect, it } from 'vitest';
import { assessment, Desk, packet } from '../engine/scripts/offline/desk.ts';

const button = { id: 123, key: '4a'.repeat(32), label: 'fixture' };
const call = { device: button.id, seq: 5 };

describe('offline drill desk', () => {
  it('rejects duplicate device IDs, keys or operator labels at startup', () => {
    const other = { id: 456, key: 'bb'.repeat(32), label: 'H002' };
    for (const duplicate of [{ id: button.id }, { key: button.key }, { label: button.label }]) {
      expect(() => new Desk(':memory:', [button, { ...other, ...duplicate }])).toThrow(/registration/);
    }
  });

  it('requires a registered device, a valid MAC and an SOS frame', () => {
    const desk = new Desk(':memory:', [button]);
    for (const invalid of [
      Buffer.alloc(0), Buffer.alloc(26), packet(button, 0, 0), packet(button, 5, 1),
      packet(button, 5, 0x81), packet({ ...button, id: 1 }, 5, 0),
      packet({ ...button, key: 'ab'.repeat(32) }, 5, 0),
    ]) expect(desk.receive(invalid)).toBeUndefined();
    expect(desk.list()).toEqual([]);
    desk.close();
    expect(() => desk.receive(packet(button, 5, 0))).toThrow();
  });

  it('never equates a send with a device echo or a human decision', () => {
    const desk = new Desk(':memory:', [button]);
    const sos = packet(button, 5, 0);
    expect(desk.receive(sos)).toEqual(packet(button, 5, 1));
    expect(desk.receive(packet(button, 4, 0))).toBeUndefined();
    expect(desk.receive(packet(button, 5, 0x82))).toBeUndefined();
    expect(desk.list()).toMatchObject([{ state: 1, echo: 0, assessment: null }]);
    expect(desk.act({ ...call, action: 'team', team: 'Crew' })).toBe(false);
    expect(desk.act({ ...call, action: 'seen' })).toBe(true);
    expect(desk.receive(sos)).toEqual(packet(button, 5, 2));
    expect(desk.receive(packet(button, 5, 0x82))).toBeUndefined();
    desk.receive(packet(button, 5, 0x81));
    expect(desk.list()).toMatchObject([{ state: 2, echo: 2 }]);
    expect(desk.act({ ...call, action: 'team', team: '' })).toBe(false);
    expect(desk.act({ ...call, action: 'team', team: 'Crew' })).toBe(true);
    expect(desk.receive(sos)).toEqual(packet(button, 5, 3));
    expect(desk.act({ ...call, action: 'end' })).toBe(true);
    expect(desk.act({ ...call, action: 'seen' })).toBe(false);
    expect(desk.receive(sos)).toEqual(packet(button, 5, 4));
    expect(desk.list()).toMatchObject([{ state: 4, echo: 2, team: 'Crew' }]);
    desk.close();
  });

  it('uses the same triage rules only after complete observations', () => {
    const facts = { people: 2, children: 1, elderly: 0, disabled: 0, depth: 'CHEST',
      rising: false, canMoveUp: true, medical: false, injured: false };
    expect(assessment(facts).priority).toBe('P1');
    expect(() => assessment({ ...facts, people: 0 })).toThrow();
    expect(() => assessment({ ...facts, elderly: null })).toThrow();
    expect(() => assessment({ ...facts, rising: undefined })).toThrow();
    const desk = new Desk(':memory:', [button]);
    desk.receive(packet(button, 5, 0));
    desk.receive(packet(button, 6, 0));
    desk.act({ ...call, action: 'seen' });
    desk.act({ ...call, action: 'assess', facts: { ...facts, depth: 'NONE' } });
    expect(desk.list()).toMatchObject([{ seq: 6, assessment: null }, { seq: 5, assessment: { priority: 'P4' } }]);
    desk.close();
  });
});

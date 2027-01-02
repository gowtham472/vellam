// Closed, synthetic model. No live endpoints, credentials or emergency traffic.
export const links = { wifi: 'Wi-Fi AP', ble: 'BLE', air: 'LoRa', usb: 'Ward USB', mains: 'Mains', relayBattery: 'Relay backup', wardBattery: 'Ward backup' };
export type Link = keyof typeof links;
export const states = ['Idle', 'On phone', 'Queued', 'Saved', 'Seen', 'Team confirmed', 'Closed'];
export type Access = 'wifi' | 'ble';
type Lane = 'access' | 'air' | 'usb' | 'local';
export interface Home {
  via: Access;
  phone: number;
  relay: number;
  desk: number;
  echo: number;
  received: number;
  poll: boolean;
  inbound: boolean;
  reply: number;
  attempts: number;
}
export function initial() {
  return {
    homes: Array.from({ length: 4 }, (_, i): Home => ({
      via: i % 2 ? 'ble' : 'wifi', phone: 0, relay: 0, desk: 0, echo: 0,
      received: 0, poll: false, inbound: false, reply: 0, attempts: 0,
    })),
    up: { wifi: true, ble: true, air: true, usb: true, mains: true, relayBattery: true, wardBattery: true },
    drop: false, auto: true, cursor: 0, serial: 0, log: [] as string[],
    lane: 'local' as Lane, active: -1, reverse: false,
  };
}
export type Field = ReturnType<typeof initial>;
export const relayOn = (m: Field) => m.up.mains || m.up.relayBattery;
export const wardOn = (m: Field) => m.up.mains || m.up.wardBattery;
export function channel(m: Field, c: Home): Access | undefined {
  if (!relayOn(m)) return;
  if (m.up[c.via]) return c.via;
  if (m.up.ble) return 'ble';
  if (m.up.wifi) return 'wifi';
}
function record(m: Field, i: number, message: string, lane: Lane = 'local', reverse = false) {
  m.active = i;
  m.lane = lane;
  m.reverse = reverse;
  m.log.unshift(++m.serial + '   ' + (i < 0 ? '' : 'H0' + (i + 1) + ' · ') + message);
  m.log.length = Math.min(80, m.log.length);
  return m;
}
export type Action = { type: 'send' | 'access' | 'officer'; i: number }
  | { type: 'toggle'; link: Link } | { type: 'step' | 'all' | 'reset' | 'drop' | 'auto' };
export function transition(state: Field, action: Action): Field {
  if (action.type === 'reset') return initial();
  const m = structuredClone(state);
  if (action.type === 'toggle') {
    const k = action.link;
    m.up[k] = !m.up[k];
    // Simulated power loss discards only in-flight work. Poll again from durable state.
    if (!relayOn(m) || !wardOn(m) || !m.up.usb || !m.up.air) {
      for (const c of m.homes) {
        c.poll = c.poll || c.inbound || c.reply > 0;
        c.inbound = false;
        c.reply = 0;
      }
    }
    return record(m, -1, links[k] + (m.up[k] ? ' restored' : ' off') + '. Stored records retained.');
  }
  if (action.type === 'auto' || action.type === 'drop') {
    const k = action.type;
    m[k] = !m[k];
    return record(m, -1, (k === 'auto' ? 'Automatic operator' : 'Lose next receipt') + (m[k] ? ' enabled.' : ' disabled.'));
  }
  if (action.type === 'all' || action.type === 'send') {
    for (const [i, c] of m.homes.entries()) {
      if (action.type === 'send' && i !== action.i) continue;
      if (!c.phone) c.phone = 1;
      else if (c.relay >= 2 && c.relay < 6) c.poll = true;
    }
    return record(m, 'i' in action ? action.i : -1, 'SOS requested. Repeated sends keep the same ticket.');
  }
  if (action.type === 'access' || action.type === 'officer') {
    const c = m.homes[action.i]!;
    if (action.type === 'access') {
      c.via = c.via === 'wifi' ? 'ble' : 'wifi';
      return record(m, action.i, 'Prefer ' + links[c.via] + '. Keep this incident.');
    }
    if (!wardOn(m) || c.desk < 3 || c.desk >= 6) return state;
    c.desk++;
    return record(m, action.i, 'Officer recorded ' + states[c.desk] + '. Await the next poll.');
  }
  // First collect pending requests over either local service, even during a radio outage.
  for (const [i, c] of m.homes.entries()) {
    const via = channel(m, c);
    if (via && c.phone === 1) {
      c.phone = c.relay = 2;
      c.poll = true;
      return record(m, i, links[via] + ' → flash. Queued locally. No ward receipt yet.', 'access');
    }
  }
  const air = relayOn(m) && wardOn(m) && m.up.air && m.up.usb;
  for (let offset = 0; offset < m.homes.length; offset++) {
    const i = (m.cursor + offset) % m.homes.length;
    const c = m.homes[i]!;
    const via = channel(m, c);
    m.cursor = (i + 1) % m.homes.length;
    if (via && c.relay > c.phone) {
      c.phone = c.relay;
      return record(m, i, 'Phone checks via ' + links[via] + ' and displays ' + states[c.phone] + '.', 'access', true);
    }
    if (via && c.phone >= 3 && c.echo < c.phone) {
      c.echo = c.phone;
      return record(m, i, 'Phone echoes ' + states[c.echo] + ' to relay via ' + links[via] + '.', 'access');
    }
    if (air && c.received < c.echo) {
      c.received = c.echo;
      return record(m, i, 'Ward records display echo for ' + states[c.received] + '. No human read inferred.', 'air');
    }
    if (wardOn(m) && m.auto && c.desk === 3 && !c.poll && !c.inbound && !c.reply && (!via || c.received >= 3)) {
      c.desk = 4;
      return record(m, i, 'Simulated officer marks Seen. The phone still needs the update.');
    }
    if (!air) continue;
    if (c.inbound) {
      m.cursor = i;
      c.inbound = false;
      const existing = c.desk > 0;
      if (!existing) c.desk = 3;
      c.reply = c.desk;
      return record(m, i, existing ? 'USB → existing ward row. Return ' + states[c.reply] + '.' : 'USB → ward database. Commit one case before replying.', 'usb');
    }
    if (c.reply) {
      const reply = c.reply;
      c.reply = 0;
      if (m.drop) {
        m.drop = false;
        c.poll = true;
        return record(m, i, 'Receipt lost. Retry the same ticket without a second row.');
      }
      c.relay = Math.max(c.relay, reply);
      return record(m, i, 'Ward → LoRa → relay. Cache matching ' + states[reply] + ' receipt.', 'air', true);
    }
    if (c.poll || c.desk > c.relay) {
      m.cursor = i;
      c.poll = false;
      c.inbound = true;
      c.attempts++;
      return record(m, i, 'Shared LoRa → ward receiver. Poll ' + c.attempts + ' for the same ticket.', 'air');
    }
  }
  return state;
}

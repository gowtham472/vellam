/**
 * The LoRa mesh: SOS requests from places with no cellular network at all.
 *
 * A resident with a Meshtastic radio (paired to their phone, or a handheld with a
 * keyboard) sends the same `VL1` code the SMS path uses. The mesh carries it node to node,
 * kilometres per hop, until a gateway hears it: a Meshtastic node attached to a small
 * computer with internet (gateway/). The gateway posts it here, then sends the sender an
 * acknowledgement over the radio.
 *
 * The path also runs back. Each heartbeat from a gateway returns the status changes of the
 * requests it relayed (acknowledged, team en route, rescued, and the rescuer's note), and
 * the gateway sends each to the node that asked for help. Someone with no phone signal
 * learns that a boat is coming.
 *
 * Gateways share one key today, named by `gatewayId`. Per-gateway keys belong with the
 * per-person accounts in docs/production-architecture.md, "Identity and privacy".
 */
import { parseSosCode } from '../core/sos-code.ts';
import { PRIORITY_LABEL, type SosRecord } from '../core/triage.ts';
import type { GatewayList, GatewayStatus, Point } from '../core/types.ts';
import { fieldsOf, HttpError, readPoint } from '../api/http.ts';
import { sameSecret } from '../api/secrets.ts';
import type { ServiceDependencies } from '../ports.ts';
import { upsert } from './sos.ts';

const GATEWAY_ID = /^[A-Za-z0-9_-]{3,40}$/;
const NODE_ID = /^![0-9a-f]{8}$/i;
/** A gateway that has not reported for this long is shown as offline. Gateways report every minute. */
export const GATEWAY_OFFLINE_SECONDS = 180;
/**
 * A LoRa text message carries at most about 230 bytes. Replies are kept under this so they
 * are never split or cut by the radio.
 */
export const MESH_TEXT_LIMIT = 200;
const MAX_UPDATES = 50;

export interface MeshReply {
  readonly accepted: boolean;
  /** Text for the gateway to send back to the node over the radio. */
  readonly reply: string;
  readonly id?: string;
  readonly priority?: string;
}

export interface MeshUpdate {
  readonly id: string;
  /** The node to send it to. */
  readonly node: string;
  readonly revision: number;
  readonly text: string;
}

export interface HeartbeatAnswer {
  readonly serverTime: string;
  readonly updates: readonly MeshUpdate[];
}


/** Keeps text to what one radio message carries, in plain ASCII so every device shows it. */
export function meshText(text: string): string {
  const ascii = text.normalize('NFKD').replace(/[^\x20-\x7E]/g, '');
  return ascii.length <= MESH_TEXT_LIMIT ? ascii : `${ascii.slice(0, MESH_TEXT_LIMIT - 3)}...`;
}

export function statusText(record: SosRecord): string {
  const words: Record<SosRecord['status'], string> = {
    OPEN: 'received, waiting for a team',
    ACKNOWLEDGED: 'seen by the rescue team',
    EN_ROUTE: 'TEAM ON THE WAY',
    RESCUED: 'marked rescued',
    CLOSED: 'closed',
  };
  return meshText(`VL #${record.id} ${record.triage.priority}: ${words[record.status]}${record.note === undefined ? '' : `. ${record.note}`}`);
}

async function requireGatewayKey(deps: ServiceDependencies, given: string | undefined): Promise<void> {
  const expected = await deps.meshGatewayKey?.();
  if (expected === undefined || expected === '') throw new HttpError(503, 'No LoRa mesh gateway is set up on this deployment');
  if (given === undefined || !sameSecret(given, expected)) throw new HttpError(401, 'The gateway key is not correct');
}

function readGatewayId(value: unknown): string {
  if (typeof value !== 'string' || !GATEWAY_ID.test(value)) throw new HttpError(400, 'gatewayId must be 3 to 40 letters, digits, dashes or underscores');
  return value;
}

function optionalNumber(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined || value === null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

/**
 * POST /mesh/relay: a gateway heard a text on the mesh. Anything that is not a VL1 code is
 * answered with `accepted: false` and no reply, so a gateway on a busy public channel does
 * not answer every chat message.
 */
export async function relayFromMesh(deps: ServiceDependencies, gatewayKey: string | undefined, body: unknown): Promise<MeshReply> {
  await requireGatewayKey(deps, gatewayKey);
  const fields = fieldsOf(body);
  const gatewayId = readGatewayId(fields['gatewayId']);
  const node = fields['from'];
  if (typeof node !== 'string' || !NODE_ID.test(node)) throw new HttpError(400, 'from must be a Meshtastic node id such as !a1b2c3d4');
  const text = typeof fields['text'] === 'string' ? fields['text'] : '';
  const parsed = parseSosCode(text);
  if (!parsed.ok) {
    return text.toUpperCase().includes('VL1')
      ? { accepted: false, reply: meshText(`VL could not read your SOS: ${parsed.reason}. Send it again from the Vellam app.`) }
      : { accepted: false, reply: '' };
  }
  let point: Point;
  try {
    point = readPoint(parsed.message.point as unknown as Record<string, unknown>);
  } catch {
    return { accepted: false, reply: meshText('VL could not read the location in your SOS. Send it again from the Vellam app.') };
  }
  const now = deps.now().toISOString();
  const rssi = optionalNumber(fields['rssi'], -200, 50);
  const snr = optionalNumber(fields['snr'], -50, 50);
  const hops = optionalNumber(fields['hops'], 0, 15);
  const meshNode = node.toLowerCase();
  const { record } = await upsert(
    deps,
    {
      id: parsed.message.id,
      point,
      facts: parsed.message.facts,
      channel: 'LORA',
      meshNode,
      radio: { gatewayId, node: meshNode, at: now, ...(rssi === undefined ? {} : { rssi }), ...(snr === undefined ? {} : { snr }), ...(hops === undefined ? {} : { hops }) },
    },
    { meshNode },
  );
  if (record.meshNode !== meshNode) {
    return { accepted: false, reply: 'VL ID already used on another path. Cannot verify this copy. Check the original request.' };
  }
  return {
    accepted: true,
    id: record.id,
    priority: record.triage.priority,
    reply: record.status === 'OPEN'
      ? meshText(`VL OK #${record.id} ${record.triage.priority} ${PRIORITY_LABEL[record.triage.priority]}. Saved by server. No team confirmed.`)
      : statusText(record),
  };
}

/**
 * POST /mesh/heartbeat, every minute from each gateway. Records how the gateway is doing
 * and answers with every change, since `since`, to requests this gateway relayed, for the
 * gateway to pass back to the senders over the radio. The gateway dedupes by revision, so
 * an update sent twice is harmless.
 */
export async function gatewayHeartbeat(deps: ServiceDependencies, gatewayKey: string | undefined, body: unknown): Promise<HeartbeatAnswer> {
  await requireGatewayKey(deps, gatewayKey);
  const fields = fieldsOf(body);
  const id = readGatewayId(fields['gatewayId']);
  const now = deps.now().toISOString();
  const previous = (await deps.repository.listGateways()).find((gateway) => gateway.id === id);
  const point = fields['lat'] === undefined || fields['lat'] === null ? undefined : readPoint(fields);
  const name = typeof fields['name'] === 'string' && fields['name'].trim() !== '' ? fields['name'].trim().slice(0, 60) : id;
  const battery = optionalNumber(fields['batteryPercent'], 0, 100);
  const status: GatewayStatus = {
    id,
    name,
    firstSeen: previous?.firstSeen ?? now,
    lastSeen: now,
    queued: optionalNumber(fields['queued'], 0, 1_000_000) ?? 0,
    nodesHeard: optionalNumber(fields['nodesHeard'], 0, 100_000) ?? 0,
    radioConnected: fields['radioConnected'] === true,
    ...(point === undefined ? {} : { point }),
    ...(battery === undefined ? {} : { batteryPercent: battery }),
    ...(typeof fields['version'] === 'string' ? { version: fields['version'].slice(0, 20) } : {}),
  };
  await deps.repository.saveGateway(status);

  const since = typeof fields['since'] === 'string' && !Number.isNaN(Date.parse(fields['since'])) ? fields['since'] : undefined;
  const updates = (await deps.repository.listSos(1000))
    .filter((record) => record.channel === 'LORA' && record.radio?.gatewayId === id && record.meshNode !== undefined)
    .filter((record) => record.revision > 1 && (since === undefined || record.updatedAt > since))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .slice(-MAX_UPDATES)
    .map((record): MeshUpdate => ({ id: record.id, node: record.meshNode ?? '', revision: record.revision, text: statusText(record) }));
  return { serverTime: now, updates };
}

/** GET /mesh/gateways, for the ward console: which gateways are up, and what they hold. */
export async function listGateways(deps: ServiceDependencies): Promise<GatewayList> {
  const now = deps.now().getTime();
  const gateways = (await deps.repository.listGateways())
    .map((gateway) => {
      const secondsSinceSeen = Math.round((now - Date.parse(gateway.lastSeen)) / 1000);
      return { ...gateway, secondsSinceSeen, online: secondsSinceSeen <= GATEWAY_OFFLINE_SECONDS };
    })
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  return { gateways };
}

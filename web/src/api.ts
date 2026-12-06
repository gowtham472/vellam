import type { CheckInCreated } from '../../engine/src/features/checkins.ts';
import type { PlaceView, TrackRecordResult } from '../../engine/src/api/service.ts';
import type { WardView } from '../../engine/src/features/ward.ts';
import type { SosFacts, SosForRescuer, SosQueue, SosStatus, TeamAssignment } from '../../engine/src/core/triage.ts';
import type { DispatchGroup } from '../../engine/src/core/dispatch.ts';
import type { ReservoirReport } from '../../engine/src/core/reservoirs.ts';
import type { GatewayList, Point, Snapshot, WaterDepth, WaterReport } from '../../engine/src/core/types.ts';

export const BASE = (import.meta.env['VITE_API_URL'] as string | undefined) ?? 'http://localhost:8787';

/** What the sender's phone learns about its own request. */
export interface SosReceipt {
  readonly id: string;
  readonly priority: string;
  readonly priorityLabel: string;
  readonly status: SosStatus;
  readonly updatedAt: string;
  readonly revision: number;
  readonly note?: string;
  readonly token?: string;
}

export interface Place {
  readonly name: string;
  readonly kind: 'LOCALITY' | 'CITY';
  readonly lat: number;
  readonly lon: number;
}

/** The request never reached the server, or the server could not answer: worth trying again later. */
export class UnreachableError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new UnreachableError('Could not reach Vellam. Check your connection and try again.');
  }
  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (response.status >= 500 || response.status === 429) throw new UnreachableError(body.message ?? `Vellam is busy (${String(response.status)})`);
  if (!response.ok) throw new Error(body.message ?? `The request failed (${String(response.status)})`);
  return body;
}

function at(point: Point): string {
  return `lat=${String(point.lat)}&lon=${String(point.lon)}`;
}

export const api = {
  places: () => request<Place[]>('/places'),
  city: (date?: string) => request<Snapshot>(`/city${date === undefined ? '' : `?date=${date}`}`),
  assess: (point: Point, date?: string) => request<PlaceView>(`/assess?${at(point)}${date === undefined ? '' : `&date=${date}`}`),
  trackRecord: (point: Point) => request<TrackRecordResult>(`/track-record?${at(point)}`),
  /** `photo` is a data URL. The API passes it to the photo check and does not keep it. */
  report: (point: Point, depth: WaterDepth, photo?: string) =>
    request<WaterReport>('/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...point, depth, ...(photo === undefined ? {} : { photo }) }),
    }),
  reservoirs: (date?: string) => request<ReservoirReport>(`/reservoirs${date === undefined ? '' : `?date=${date}`}`),
  /** Starts vulnerable-person check-ins for a street. */
  checkIn: (point: Point, email: string, backupEmail?: string) =>
    request<CheckInCreated>('/checkins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...point, email, ...(backupEmail === undefined || backupEmail === '' ? {} : { backupEmail }) }),
    }),
  answerCheckIn: (id: string, token: string, action: 'safe' | 'remove') =>
    request<{ message: string }>(`/checkins/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    }),
  /** The ward officer console. The key travels in a header, never in the address. */
  ward: (point: Point, radiusMetres: number, key: string) =>
    request<WardView>(`/ward?${at(point)}&radius=${String(radiusMetres)}`, { headers: { 'x-ward-key': key } }),
  /** Sends an SOS. `token` proves a later update comes from the same phone. */
  sendSos: (id: string, point: Point, facts: SosFacts, token?: string) =>
    request<SosReceipt>('/sos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, ...point, ...facts, ...(token === undefined ? {} : { token }) }),
    }),
  /** How a request this phone sent stands. The token travels in a header. */
  sosReceipt: (id: string, token: string) => request<SosReceipt>(`/sos/${encodeURIComponent(id)}`, { headers: { 'x-sos-token': token } }),
  cancelSos: (id: string, token: string) =>
    request<SosReceipt>(`/sos/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    }),
  /** Open rescue requests around a point, most urgent first. Ward key required. */
  sosQueue: (point: Point, radiusMetres: number, key: string) =>
    request<SosQueue>(`/sos?${at(point)}&radius=${String(radiusMetres)}`, { headers: { 'x-ward-key': key } }),
  /** Moves a request forward, with an optional note the sender sees. */
  sosStatus: (id: string, status: SosStatus, key: string, note?: string) =>
    request<SosForRescuer>(`/sos/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ward-key': key },
      body: JSON.stringify(note === undefined || note.trim() === '' ? { status } : { status, note }),
    }),
  /** Open requests grouped into one job per team, most urgent first. */
  sosGroups: (key: string, radiusMetres?: number, capacity?: number) =>
    request<{ groups: DispatchGroup[]; requests: SosForRescuer[] }>(
      `/sos/groups?${new URLSearchParams({ ...(radiusMetres === undefined ? {} : { radius: String(radiusMetres) }), ...(capacity === undefined ? {} : { capacity: String(capacity) }) }).toString()}`,
      { headers: { 'x-ward-key': key } },
    ),
  /** Sends a named team to requests; the answer carries the token for the team's link. */
  assignTeam: (ids: readonly string[], team: string, key: string) =>
    request<{ team: TeamAssignment; requests: SosForRescuer[] }>('/sos/assign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ward-key': key },
      body: JSON.stringify({ ids, team }),
    }),
  /** LoRa mesh gateways and whether each is reporting. */
  gateways: (key: string) => request<GatewayList>('/mesh/gateways', { headers: { 'x-ward-key': key } }),
  /** Subscribes to city alerts, and to one street when `street` is given. */
  subscribe: (email: string, street?: { point: Point; name: string }) =>
    request<{ message: string }>('/alerts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(street === undefined ? { email } : { email, ...street.point, name: street.name }),
    }),
};

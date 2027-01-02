import { createCheckIn, markSafe, removeCheckIn } from '../features/checkins.ts';
import { assignTeam, cancelSos, createSos, receiveSms, sosGroups, sosQueue, sosReceipt, updateSosStatus } from '../features/sos.ts';
import { gatewayHeartbeat, listGateways, relayFromMesh } from '../features/mesh.ts';
import { wardView } from '../features/ward.ts';
import { requireWardKey } from '../features/ward-key.ts';
import { subscribe } from '../features/alerts.ts';
import { trackRecord, viewPlace } from '../features/place.ts';
import { createReport, reportsAround } from '../features/reports.ts';
import { CITY_PACKS, cityAt, cityById, datasetKey, listPlaces } from '../data/reference.ts';
import { reservoirsFor } from '../pipeline/context.ts';
import { LIVE_GRID } from '../pipeline/grid.ts';
import { citySnapshot } from '../pipeline/snapshot.ts';
import { SourceUnavailableError } from '../sources/resilience.ts';
import type { ServiceDependencies } from '../ports.ts';
import { HttpError, readDate, readPoint } from './http.ts';

export interface ApiRequest {
  readonly method: string;
  readonly path: string;
  readonly query: Record<string, string | undefined>;
  /** Header names in lower case. */
  readonly headers?: Record<string, string | undefined>;
  readonly body?: string;
}

export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
  /** Extra response headers, such as caching for the grid. */
  readonly headers?: Record<string, string>;
}

/**
 * Responses a CDN may keep. The grid changes hourly and the snapshot every three hours;
 * five minutes keeps a city-wide surge off the API while a new grid still shows promptly.
 */
const SHARED_CACHE = { 'cache-control': 'public, max-age=300, stale-if-error=86400' };
const NO_STORE = { 'cache-control': 'no-store' };

function parseBody(body: string | undefined): unknown {
  try {
    return JSON.parse(body ?? '');
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON');
  }
}

const SOS_ITEM = /^(GET|POST) \/sos\/([A-Za-z0-9-]{8,36})(?:\/(cancel|status))?$/;
const CHECKIN_ITEM = /^POST \/checkins\/([A-Za-z0-9-]{1,64})\/(safe|remove)$/;

/** Maps a request to a feature and turns failures into responses a browser can show. */
export async function routeRequest(deps: ServiceDependencies, request: ApiRequest): Promise<ApiResponse> {
  const header = (name: string): string | undefined => request.headers?.[name];
  try {
    const route = `${request.method} ${request.path}`;
    const cityId = request.query['city'];
    const selected = () => cityId === undefined ? undefined : cityById(cityId, deps.cities);
    switch (route) {
      case 'GET /cities':
        return { status: 200, headers: SHARED_CACHE, body: (deps.cities ?? CITY_PACKS).map(({ id, name, revision, grid, places }) =>
          ({ id, name, revision, grid, localities: places.length })) };
      case 'GET /places':
        return { status: 200, body: listPlaces(selected()), headers: SHARED_CACHE };
      case 'GET /assess': {
        const point = readPoint(request.query);
        const city = selected();
        if (city && cityAt(point, deps.cities)?.id !== city.id) throw new HttpError(400, 'Point outside selected city');
        return { status: 200, body: await viewPlace(deps, point, readDate(request.query['date'])) };
      }
      case 'GET /track-record':
        return { status: 200, body: await trackRecord(deps, readPoint(request.query)) };
      case 'GET /reports':
        return { status: 200, body: await reportsAround(deps, readPoint(request.query)) };
      case 'POST /reports':
        return { status: 201, body: await createReport(deps, parseBody(request.body)) };
      case 'GET /reservoirs':
        if (selected() && cityId !== 'chennai') throw new HttpError(404, 'No reservoir feed configured for this city');
        return { status: 200, body: await reservoirsFor(deps, readDate(request.query['date'])) };
      case 'GET /city':
        return { status: 200, body: await citySnapshot(deps, readDate(request.query['date']), cityId), headers: SHARED_CACHE };
      case 'GET /grid': {
        const grid = await deps.repository.getGrid(datasetKey(selected(), LIVE_GRID));
        if (grid === undefined) throw new HttpError(404, 'The city grid has not been built yet');
        return { status: 200, body: grid, headers: SHARED_CACHE };
      }
      case 'POST /alerts':
        return { status: 202, body: await subscribe(deps, parseBody(request.body)) };
      case 'POST /checkins':
        return { status: 201, body: await createCheckIn(deps, parseBody(request.body)) };
      case 'GET /ward':
        await requireWardKey(deps, header('x-ward-key'));
        return { status: 200, body: await wardView(deps, request.query), headers: NO_STORE };
      case 'POST /sos':
        return { status: 201, body: await createSos(deps, parseBody(request.body)), headers: NO_STORE };
      case 'POST /sos/sms':
        return { status: 200, body: await receiveSms(deps, header('x-gateway-key'), parseBody(request.body)), headers: NO_STORE };
      case 'GET /sos':
        await requireWardKey(deps, header('x-ward-key'));
        return { status: 200, body: await sosQueue(deps, request.query), headers: NO_STORE };
      case 'GET /sos/groups':
        await requireWardKey(deps, header('x-ward-key'));
        return { status: 200, body: await sosGroups(deps, request.query), headers: NO_STORE };
      case 'POST /sos/assign':
        await requireWardKey(deps, header('x-ward-key'));
        return { status: 201, body: await assignTeam(deps, parseBody(request.body)), headers: NO_STORE };
      case 'POST /mesh/relay':
        return { status: 200, body: await relayFromMesh(deps, header('x-gateway-key'), parseBody(request.body)), headers: NO_STORE };
      case 'POST /mesh/heartbeat':
        return { status: 200, body: await gatewayHeartbeat(deps, header('x-gateway-key'), parseBody(request.body)), headers: NO_STORE };
      case 'GET /mesh/gateways':
        await requireWardKey(deps, header('x-ward-key'));
        return { status: 200, body: await listGateways(deps), headers: NO_STORE };
      default: {
        const sos = SOS_ITEM.exec(route);
        if (sos?.[2] !== undefined) {
          const [, method, id, action] = sos;
          if (method === 'GET' && action === undefined) return { status: 200, body: await sosReceipt(deps, id, header('x-sos-token')), headers: NO_STORE };
          if (method === 'POST' && action === 'cancel') return { status: 200, body: await cancelSos(deps, id, parseBody(request.body)), headers: NO_STORE };
          if (method === 'POST' && action === 'status') {
            // A rescue team updates with the token from its shared link; a ward officer with the ward key.
            const teamToken = header('x-team-token');
            if (teamToken === undefined) await requireWardKey(deps, header('x-ward-key'));
            return { status: 200, body: await updateSosStatus(deps, id, parseBody(request.body), teamToken), headers: NO_STORE };
          }
        }
        const checkIn = CHECKIN_ITEM.exec(route);
        if (checkIn?.[1] !== undefined) {
          const body = parseBody(request.body);
          return { status: 200, body: checkIn[2] === 'safe' ? await markSafe(deps, checkIn[1], body) : await removeCheckIn(deps, checkIn[1], body) };
        }
        return { status: 404, body: { message: `No route for ${route}` } };
      }
    }
  } catch (error) {
    if (error instanceof HttpError) return { status: error.status, body: { message: error.message } };
    // Upstream errors can quote URLs and internal names; the caller gets a plain message
    // and the detail goes to the log.
    console.error('Request failed', { path: request.path, error });
    const down = error instanceof SourceUnavailableError;
    return {
      status: down ? 503 : 502,
      body: { message: 'Vellam could not reach its weather or terrain source. Try again in a minute.' },
      headers: down ? { 'retry-after': '60' } : {},
    };
  }
}

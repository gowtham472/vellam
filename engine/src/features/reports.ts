/** Residents' reports of water in their street, with an optional photo a model checks. */
import { distanceMetres } from '../core/geo.ts';
import { photoVerdict } from '../core/reports.ts';
import type { PhotoCheck, Point, WaterDepth, WaterReport } from '../core/types.ts';
import { HttpError, readPoint } from '../api/http.ts';
import type { ServiceDependencies } from '../ports.ts';
import type { Photo } from '../sources/clef.ts';

const REPORT_RADIUS_METRES = 1500;
const DEPTHS: readonly WaterDepth[] = ['NONE', 'ANKLE', 'KNEE', 'WAIST'];
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** About 1.5 MB of image once decoded. The page shrinks a photo well below this before sending. */
const MAX_PHOTO_BASE64 = 2_000_000;

export async function reportsAround(deps: ServiceDependencies, point: Point): Promise<WaterReport[]> {
  const nearby = await deps.repository.reportsNear(point, deps.now());
  return nearby
    .filter((report) => distanceMetres(point, report.point) <= REPORT_RADIUS_METRES)
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** Reads an optional photo sent as a data URL, the form a browser produces. */
function readPhoto(value: unknown): Photo | undefined {
  if (value === undefined || value === null) return undefined;
  const match = typeof value === 'string' ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value) : null;
  const contentType = PHOTO_TYPES.find((type) => type === match?.[1]);
  const base64 = match?.[2];
  if (contentType === undefined || base64 === undefined) throw new HttpError(400, 'photo must be a JPEG, PNG or WebP image sent as a data URL');
  if (base64.length > MAX_PHOTO_BASE64) throw new HttpError(413, 'The photo is too large. Send one under 1.5 MB');
  return { contentType, base64 };
}

/**
 * A report is worth keeping even when its photo cannot be checked, so a failure here leaves
 * the report without a verdict and does not fail the request.
 */
async function checkPhoto(deps: ServiceDependencies, photo: Photo): Promise<PhotoCheck | undefined> {
  if (deps.judgePhoto === undefined) return undefined;
  try {
    const judgement = await deps.judgePhoto(photo);
    return { verdict: photoVerdict(judgement.waterProbability), waterProbability: judgement.waterProbability, depth: judgement.depth };
  } catch (error) {
    console.error('A report photo could not be checked', { error });
    return undefined;
  }
}

/**
 * Stores what a resident sees outside. A report carries a place, a depth and a time, and
 * nothing that identifies the person, so there is no free text to moderate or to leak.
 * The photo, when one is sent, is passed to the model and then dropped; only the verdict
 * is stored with the report.
 */
export async function createReport(deps: ServiceDependencies, body: unknown): Promise<WaterReport> {
  if (typeof body !== 'object' || body === null) throw new HttpError(400, 'Send a JSON object with lat, lon and depth');
  const fields = body as Record<string, unknown>;
  const point = readPoint(fields);
  const depth = fields['depth'];
  if (typeof depth !== 'string' || !DEPTHS.includes(depth as WaterDepth)) {
    throw new HttpError(400, `depth must be one of ${DEPTHS.join(', ')}`);
  }
  const photo = readPhoto(fields['photo']);
  const now = deps.now();
  const check = photo === undefined ? undefined : await checkPhoto(deps, photo);
  const report: WaterReport = { id: deps.newId(), point, depth: depth as WaterDepth, at: now.toISOString(), ...(check === undefined ? {} : { photo: check }) };
  await deps.repository.saveReport(report, now);
  // Water reported, and not contradicted by its own photo, joins the street's lasting record.
  if (report.depth !== 'NONE' && report.photo?.verdict !== 'NO_WATER') {
    try {
      await deps.repository.recordFlooding(report);
    } catch (error) {
      console.error('A report could not be added to the flood record', { error });
    }
  }
  return report;
}

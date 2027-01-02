import type { Point } from '../core/types.ts';

/** A failure the caller caused or should know about, with the status and message to send back. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Reads `lat` and `lon` and rejects anything that is not a place in India. */
export function readPoint(source: Record<string, unknown>): Point {
  for (const value of [source['lat'], source['lon']]) {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))) {
      throw new HttpError(400, 'lat and lon are required numbers');
    }
  }
  const lat = Number(source['lat']);
  const lon = Number(source['lon']);
  if (source['lat'] === undefined || source['lon'] === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new HttpError(400, 'lat and lon are required numbers');
  }
  if (lat < 6 || lat > 37.5 || lon < 68 || lon > 97.5) {
    throw new HttpError(400, 'Vellam covers places in India only');
  }
  return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
}

export function readDate(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'date must look like 2023-12-04');
  }
  return value;
}

export function fieldsOf(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new HttpError(400, 'Send a JSON object');
  return body as Record<string, unknown>;
}


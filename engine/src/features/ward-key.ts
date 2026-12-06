import { createHash, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../api/http.ts';
import type { ServiceDependencies } from '../ports.ts';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/**
 * Check-ins carry the street of a vulnerable person, so the ward console asks for an access
 * key. It is compared in constant time, so it cannot be guessed a character at a time.
 */
export async function requireWardKey(deps: ServiceDependencies, given: string | undefined): Promise<void> {
  const key = await deps.wardKey?.();
  if (key === undefined || key === '') throw new HttpError(503, 'The ward console is not set up on this deployment');
  if (given === undefined || !timingSafeEqual(digest(given), digest(key))) throw new HttpError(401, 'The ward access key is not correct');
}

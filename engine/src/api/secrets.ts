import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Compares secrets in constant time, so they cannot be guessed a character at a time.
 * Kept apart from api/http.ts, which the web app reaches through shared types and which
 * must therefore not depend on Node.
 */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string): Buffer => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

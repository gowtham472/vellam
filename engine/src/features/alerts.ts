/** Email alerts for the city, or for one street. */
import { HttpError, readPoint } from '../api/http.ts';
import { placeKey } from '../api/repository.ts';
import type { ServiceDependencies } from '../ports.ts';

export async function subscribe(deps: ServiceDependencies, body: unknown): Promise<{ message: string }> {
  const email = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['email'] : undefined;
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpError(400, 'Enter a valid email address');
  }
  if (deps.subscribeToAlerts === undefined) throw new HttpError(503, 'Alerts are not set up on this deployment');
  const fields = body as Record<string, unknown>;
  // A street is optional: without one the address hears about the city as a whole.
  const street = fields['lat'] === undefined ? undefined : readPoint(fields);
  const name = typeof fields['name'] === 'string' && fields['name'].trim() !== '' ? fields['name'].trim().slice(0, 80) : 'your street';
  const key = street === undefined ? undefined : placeKey(street);
  const added = await deps.subscribeToAlerts(email, key);
  if (!added) {
    throw new HttpError(409, 'This address is already subscribed. To watch a different street, unsubscribe with the link in any Vellam email, then subscribe again.');
  }
  // The street is stored without the address, which stays with the notification service.
  if (street !== undefined && key !== undefined) await deps.repository.saveWatch({ key, point: street, name });
  return {
    message:
      street === undefined
        ? 'Check your inbox and confirm the subscription to start receiving alerts'
        : `Check your inbox and confirm. You will hear when ${name} reaches high risk, and when risk appears in the places Vellam watches`,
  };
}

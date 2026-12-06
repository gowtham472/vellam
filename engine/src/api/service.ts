/**
 * The engine's public surface, in one place for the web app, the scripts and the tests.
 * Nothing is implemented here; each export lives in its layer:
 *
 *   core/       pure rules: no I/O, no clock, deterministic, unit tested
 *   sources/    adapters for services Vellam does not run, plus the circuit breaker
 *   pipeline/   staged jobs that combine sources and rules: one place, the city snapshot, the grid
 *   features/   what users do: view a place, report water, subscribe, check-ins, SOS, ward console
 *   api/        HTTP: input readers, routing, the repository, production wiring
 *   ports.ts    the interface between them, so every adapter can be swapped
 */
export type { RainSeries, ServiceDependencies } from '../ports.ts';
export { HttpError, readDate, readPoint } from './http.ts';
export { floodedStreetNear, listPlaces } from '../data/reference.ts';
export { reservoirsFor } from '../pipeline/context.ts';
export { assessPlace } from '../pipeline/assess-place.ts';
export { ALERT_LEVELS, buildSnapshot, citySnapshot, LIVE_SNAPSHOT } from '../pipeline/snapshot.ts';
export { buildGrid, LIVE_GRID } from '../pipeline/grid.ts';
export { trackRecord, viewPlace, type PlaceView, type TrackRecordResult } from '../features/place.ts';
export { createReport, reportsAround } from '../features/reports.ts';
export { subscribe } from '../features/alerts.ts';

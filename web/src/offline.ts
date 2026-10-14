import type { PlaceView } from '../../engine/src/api/service.ts';
import type { Point } from '../../engine/src/core/types.ts';

/**
 * The last answers a resident looked at, kept on the phone so they still open when the
 * network fails in a flood: the level, what to do, the helplines and the higher ground
 * nearby. Storage can be missing or full; then nothing is kept and nothing breaks.
 */

const KEY = 'vellam-offline';
const KEEP = 5;

export interface HigherSpot {
  readonly point: Point;
  readonly height: number;
  readonly metres: number;
}

export interface SavedAnswer {
  readonly point: Point;
  readonly title: string;
  readonly savedAt: string;
  readonly view: PlaceView;
  readonly spots?: readonly HigherSpot[];
}

function same(a: Point, b: Point): boolean {
  return a.lat.toFixed(4) === b.lat.toFixed(4) && a.lon.toFixed(4) === b.lon.toFixed(4);
}

function readAll(): SavedAnswer[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as SavedAnswer[]) : [];
  } catch {
    return [];
  }
}

function writeAll(answers: readonly SavedAnswer[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(answers.slice(0, KEEP)));
  } catch {
    // Storage is unavailable or full; the page works without it.
  }
}

/** Keeps a live answer, newest first. Higher ground found earlier for the same spot is kept with it. */
export function saveAnswer(point: Point, title: string, view: PlaceView): void {
  const all = readAll();
  const previous = all.find((answer) => same(answer.point, point));
  const saved: SavedAnswer = {
    point,
    title,
    savedAt: new Date().toISOString(),
    view,
    ...(previous?.spots === undefined ? {} : { spots: previous.spots }),
  };
  writeAll([saved, ...all.filter((answer) => !same(answer.point, point))]);
}

export function saveSpots(point: Point, spots: readonly HigherSpot[]): void {
  const all = readAll();
  if (!all.some((answer) => same(answer.point, point))) return;
  writeAll(all.map((answer) => (same(answer.point, point) ? { ...answer, spots } : answer)));
}

export function savedAnswer(point: Point): SavedAnswer | undefined {
  return readAll().find((answer) => same(answer.point, point));
}

export function latestAnswer(): SavedAnswer | undefined {
  return readAll()[0];
}

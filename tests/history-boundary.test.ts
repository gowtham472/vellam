import { describe, expect, it } from 'vitest';
import { addHours, assess, assessmentReasons, type AssessmentInput } from '../engine/src/core/assess.ts';
import { FLOOD_HISTORY, LOCALITIES, floodedStreetNear } from '../engine/src/data/reference.ts';
import { historyBoundaryHits, type FloodHistory } from '../engine/src/core/water.ts';

const point = LOCALITIES.find((p) => p.name === 'Perungudi')!;
const nearest = floodedStreetNear(point);
const historyHits = historyBoundaryHits(FLOOD_HISTORY, point, nearest);
// Controlled 24-hour total, not a claim about the actual hourly observations.
function run(daily: number, overrides: Partial<AssessmentInput> = {}) {
  const series = Array.from({ length: 120 }, (_, i) => ({
    time: addHours('2023-12-01T00:00', i),
    mm: i >= 72 && i < 96 ? daily / 24 : 0,
  }));
  return assess({ point, mapped: true, series, nowIndex: 72, basis: 'REPLAY', terrain: { elevation: 9, surroundings: [8, 6, 6, 6, 12, 6, 4, 4] },
    ...(nearest === undefined ? {} : { floodedStreetMetres: nearest }), historyHits, ...overrides });
}

describe('history at a boundary', () => {
  it('checks the real map around the reference point and explains every raised window', () => {
    expect(nearest).toBe(201);
    expect(historyHits).toBe(4);
    expect(run(191.8, { historyHits: 0 }).level).toBe('WATCH');
    const result = run(191.8);
    expect(result.level).toBe('HIGH');
    expect(result.susceptibility).toBe('NONE');
    expect(result.peak?.historyHits).toBe(4);
    expect(result.windows.filter((w) => w.historyHits)).toHaveLength(3);
    expect(result.windows.at(-1)?.level).toBe('LOW');
    expect(result.evidence.some((e) => e.source === 'HISTORY' && e.statement.includes('4 of 8'))).toBe(true);
    expect(result.decisions?.some((d) => d.step === 'WINDOW' && d.inputs['historyHits'] === 4 && d.outcome === 'HIGH')).toBe(true);
    expect(assessmentReasons(result)).toEqual(['Very heavy rain near streets marked flooded in 2015']);
  });

  it('uses the same rule at an unrelated location and keeps weaker signals at WATCH', () => {
    const elsewhere = { point: {lat: 13, lon: 80.24}, basis: 'FORECAST' as const, floodedStreetMetres: 211 };
    expect(run(115.6, elsewhere).level).toBe('HIGH');
    expect(run(115.5, elsewhere).level).toBe('WATCH');
    expect(run(0, elsewhere).level).toBe('LOW');
    expect(run(191.8, { ...elsewhere, historyHits: 3 }).level).toBe('WATCH');
    expect(run(191.8, { ...elsewhere, mapped: false }).level).toBe('WATCH');
    expect(run(191.8, { ...elsewhere, floodedStreetMetres: 320 }).level).toBe('WATCH');
    for (const historyHits of [-1, 4.5, 9, NaN]) expect(run(191.8, { ...elsewhere, historyHits }).level).toBe('WATCH');
  });

  it('never doubles direct evidence, overrides raised ground or escalates HIGH to SEVERE', () => {
    expect(run(191.8, { floodedStreetMetres: 200 }).peak?.historyHits).toBeUndefined();
    expect(run(191.8, { terrain: { elevation: 18, surroundings: [5, 5, 6] } }).level).toBe('WATCH');
    expect(run(191.8, { terrain: { elevation: 4, surroundings: [4] } }).level).toBe('HIGH');
    expect(run(204.5).level).toBe('HIGH');
    // The first HIGH window can precede the maximum 24-hour rainfall.
    expect(run(204.5).windows.find((w) => w.rainClass === 'EXTREMELY_HEAVY')).toMatchObject({ level: 'HIGH' });
    expect(run(204.5).windows.find((w) => w.rainClass === 'EXTREMELY_HEAVY')?.historyHits).toBeUndefined();
  });

  it('skips incomplete map edges and sites outside the probe band', () => {
    const edge: FloodHistory = { bounds:[13,80,14,81], points:[[13,80.24]] };
    expect(historyBoundaryHits(edge, { lat: 13, lon: 80.24 }, 201)).toBe(0);
    for (const distance of [undefined, 60, 200, 300]) expect(historyBoundaryHits(FLOOD_HISTORY, point, distance)).toBe(0);
  });
});


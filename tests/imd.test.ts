import { expect, it } from 'vitest';
import { adjustReplay } from '../engine/src/pipeline/imd.ts';
import type { RainSeries } from '../engine/src/ports.ts';

const point = { lat: 13, lon: 80 };
function sample(mm = 1): RainSeries {
  return {
    nowIndex: 0,
    series: Array.from({ length: 49 }, (_, i) => ({
      time: new Date(Date.UTC(2015, 11, 1, 0) + i * 3600000).toISOString().slice(0, 16), mm,
    })),
    source: { provider: 'Open-Meteo', dataset: 'REANALYSIS', model: 'era5', cell: point, gapHours: 0 },
  };
}

it('conserves the IMD daily total across two half hours without altering the original', () => {
  const raw = sample();
  const corrected = adjustReplay(raw, point);
  expect(corrected.source?.imdDays).toEqual([{ ...point, date: '2015-12-02', mm: 349.63, modelMm: 24 }]);
  const values = corrected.series.map(h => h.mm);
  expect(values[8]).toBeCloseTo((1 + 349.63 / 24) / 2);
  expect(values[32]).toEqual(values[8]);
  expect(values.reduce((a, b) => a + b, 0)).toBeCloseTo(349.63 + 25);
  expect(raw.series.every(h => h.mm === 1)).toBe(true);
  expect(adjustReplay(corrected, point)).toBe(corrected);
});

it('leaves forecasts, distant points, missing hours and zero model totals alone', () => {
  const raw = sample();
  expect(adjustReplay(raw, { lat: 12, lon: 77 })).toBe(raw);
  for (const r of [sample(0), { ...raw, source: { ...raw.source!, gapHours: 1 } },
    { ...raw, source: { ...raw.source!, dataset: 'FORECAST' as const } }]) {
    expect(adjustReplay(r, point)).toBe(r);
  }
});

it('allows a lower gauge estimate and ignores incomplete days', () => {
  const raw = sample(20);
  expect(adjustReplay(raw, point).series[15]!.mm).toBeLessThan(20);
  raw.series.splice(32);
  expect(adjustReplay(raw, point)).toBe(raw);
});

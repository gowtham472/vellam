import grid from '../data/imd-days.json' with { type: 'json' };
import type { Point } from '../core/types.ts';
import type { RainSeries } from '../ports.ts';

const days: Record<string, number[][]> = grid;

// IMD reports the day ending at 08:30 IST. Split the boundary hour equally
// between days. Scale against original buckets, never an already adjusted day.
export function adjustReplay(raw: RainSeries, point: Point): RainSeries {
  const { source, series } = raw;
  if (!source || source.dataset === 'FORECAST' || source.gapHours || source.imdDays) return raw;
  const imdDays = [];
  const weights = series.map(() => 1);
  for (let end = 24; end < series.length; end++) {
    const time = series[end]!.time;
    if (!time.endsWith('T08:00')) continue;
    const date = time.slice(0, 10);
    let best = 35; // km, bounded coastal fallback for masked offshore cells
    let cell;
    for (const row of days[date] ?? []) {
      const lat = row[0]!, lon = row[1]!, mm = row[2]!;
      const distance = 111.2 * Math.hypot(point.lat - lat, (point.lon - lon) * Math.cos(point.lat * Math.PI / 180));
      if (distance < best && Number.isFinite(mm) && mm >= 0) {
        best = distance;
        cell = { lat, lon, mm };
      }
    }
    if (!cell) continue;
    const start = end - 24;
    const fraction = (i: number) => i === start || i === end ? 0.5 : 1;
    let total = 0;
    for (let i = start; i <= end; i++) total += series[i]!.mm * fraction(i);
    if (!(total > 0)) continue; // no hourly shape to redistribute
    const scale = cell.mm / total;
    for (let i = start; i <= end; i++) weights[i] = weights[i]! + fraction(i) * (scale - 1);
    imdDays.push({ date, ...cell, modelMm: total });
  }
  if (!imdDays.length) return raw;
  return {
    ...raw, source: { ...source, imdDays },
    series: series.map((h, i) => ({ ...h, mm: h.mm * Math.max(0, weights[i]!) })),
  };
}

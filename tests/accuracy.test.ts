/** Data integrity and traceability: missing rain, model choice, provenance and the decision trail. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addHours, assess, RULES_VERSION } from '../engine/src/core/assess.ts';
import { applyReports } from '../engine/src/core/reports.ts';
import type { HourlyRain } from '../engine/src/core/types.ts';
import { MemoryRepository } from '../engine/src/api/repository.ts';
import type { DecisionRecord, ServiceDependencies } from '../engine/src/ports.ts';
import { assessPlace } from '../engine/src/pipeline/assess-place.ts';
import { fetchReplay, fillGaps, MAX_FILLED_GAP_HOURS } from '../engine/src/sources/open-meteo.ts';

const times = Array.from({ length: 10 }, (_, i) => addHours('2023-12-01T00:00', i));

describe('missing rain', () => {
  it('fills a short gap from its neighbours and counts it, never reading it as dry', () => {
    const filled = fillGaps(times, [0, 10, null, 20, 0, 0, 0, 0, 0, 0], 0, 10);
    expect(filled.series[2]?.mm).toBe(15);
    expect(filled.gapHours).toBe(1);
    expect(filled.longestGap).toBe(1);
  });

  it('measures the longest run of missing hours', () => {
    const filled = fillGaps(times, [5, null, null, null, null, 5, 0, 0, 0, 0], 0, 10);
    expect(filled.longestGap).toBeGreaterThan(MAX_FILLED_GAP_HOURS);
  });

  it('only counts gaps inside the hours the rules read', () => {
    expect(fillGaps(times, [null, 1, 1, 1, 1, 1, 1, 1, 1, 1], 2, 10).gapHours).toBe(0);
  });
});

describe('model choice for replays', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubArchive(values: (number | null)[]): string[] {
    const urls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      urls.push(url);
      const hours = Array.from({ length: values.length }, (_, i) => addHours('2015-11-28T00:00', i));
      return Promise.resolve(new Response(JSON.stringify({ latitude: 13, longitude: 80.25, hourly: { time: hours, precipitation: values } }), { status: 200 }));
    });
    return urls;
  }

  it('asks for ERA5 before 2017, when IFS analyses do not exist, and says so', async () => {
    const urls = stubArchive(Array.from({ length: 144 }, () => 1));
    const rain = await fetchReplay({ lat: 13.06, lon: 80.24 }, '2015-12-01');
    expect(urls[0]).toContain('models=era5');
    expect(rain.source).toMatchObject({ dataset: 'REANALYSIS', model: 'era5', resolutionKm: 31, gapHours: 0, cell: { lat: 13, lon: 80.25 } });
  });

  it('asks for the IFS analysis from 2017', async () => {
    const urls = stubArchive(Array.from({ length: 144 }, () => 1));
    await fetchReplay({ lat: 13.06, lon: 80.24 }, '2023-12-04').catch(() => undefined);
    expect(urls[0]).toContain('models=ecmwf_ifs');
  });

  it('refuses a record with a long gap instead of treating it as dry', async () => {
    stubArchive(Array.from({ length: 144 }, (_, i) => (i >= 80 && i < 90 ? null : 1)));
    await expect(fetchReplay({ lat: 13.06, lon: 80.24 }, '2015-12-01')).rejects.toThrow(/missing/);
  });
});

function series(mm: (hour: number) => number): HourlyRain[] {
  return Array.from({ length: 144 }, (_, i) => ({ time: addHours('2026-10-08T00:00', i), mm: mm(i) }));
}

describe('decision trail', () => {
  const input = { point: { lat: 13, lon: 80.2 }, basis: 'FORECAST' as const, terrain: { elevation: 4, surroundings: [12, 12, 12, 12] }, mapped: false, nowIndex: 85 };

  it('records each rule in order, with the values it used', () => {
    const result = assess({ ...input, series: series((i) => (i >= 90 && i < 100 ? 14 : 0)) });
    const steps = result.decisions?.map((decision) => decision.step) ?? [];
    expect(steps[0]).toBe('RAIN_CLASS');
    expect(steps).toContain('FACTOR');
    expect(steps).toContain('SUSCEPTIBILITY');
    expect(steps.filter((step) => step === 'WINDOW')).toHaveLength(8);
    expect(result.decisions?.at(-1)).toMatchObject({ step: 'LEVEL', outcome: result.level, inputs: { rulesVersion: RULES_VERSION } });
    expect(result.decisions?.find((decision) => decision.step === 'RAIN_CLASS')?.inputs['wettest24hMm']).toBe(140);
  });

  it('adds the reports floor when neighbours raise the level', () => {
    const base = assess({ ...input, series: series(() => 0) });
    const raised = applyReports(base, [
      { depth: 'KNEE', distanceMetres: 50, hoursAgo: 1 },
      { depth: 'KNEE', distanceMetres: 80, hoursAgo: 2 },
    ]);
    expect(raised.decisions?.at(-1)).toMatchObject({ step: 'REPORT_FLOOR', outcome: 'raised to HIGH' });
  });
});

describe('provenance and the decision log', () => {
  it('names the rain model and cell, the elevation model and the rules version, and logs the assessment', async () => {
    const logged: DecisionRecord[] = [];
    const deps = {
      repository: new MemoryRepository(),
      fetchForecast: () =>
        Promise.resolve({
          series: series(() => 0),
          nowIndex: 85,
          source: { provider: 'Open-Meteo' as const, dataset: 'FORECAST' as const, model: 'ecmwf_ifs', resolutionKm: 9, cell: { lat: 12.97, lon: 80.182 }, gapHours: 2 },
        }),
      fetchReplay: () => Promise.reject(new Error('unused')),
      fetchTerrain: () => Promise.resolve({ elevation: 9, surroundings: [9, 9, 9, 9] }),
      fetchForecastHistory: () => Promise.resolve([]),
      fetchReservoirs: () => Promise.resolve({ asOn: '2026-10-09', readings: [] }),
      logDecision: (record: DecisionRecord) => logged.push(record),
      now: () => new Date('2026-10-11T08:00:00Z'),
      newId: () => 'x',
    } as ServiceDependencies;
    const result = await assessPlace(deps, { lat: 12.9756, lon: 80.2207 });
    expect(result.provenance).toMatchObject({ rulesVersion: RULES_VERSION, rain: { model: 'ecmwf_ifs', cell: { lat: 12.97, lon: 80.182 } } });
    expect(result.provenance?.elevation).toContain('Copernicus');
    expect(result.quality).toMatchObject({ rainGapHours: 2 });
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ level: result.level, basis: 'FORECAST' });
    expect(logged[0]?.decisions.length).toBeGreaterThan(5);
  });
});

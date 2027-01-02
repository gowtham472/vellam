/**
 * Replays Cyclone Michaung, 4 December 2023, through the engine for every locality in
 * `chennai-places.json` and compares the result with localities that relief agencies and
 * the press documented as flooded.
 *
 * The replay uses the rain on record, not a forecast, so this tests the part of the model
 * that judges places. It says nothing about forecast skill; `trackRecord` measures that.
 *
 *   npm run backtest            prints the table
 *   npm run backtest -- --write also writes docs/backtest-YYYY-MM-DD.md
 */
import { writeFileSync } from 'node:fs';
import { assessmentReasons, RULES_VERSION } from '../src/core/assess.ts';
import { MemoryRepository } from '../src/api/repository.ts';
import { assessPlace, type ServiceDependencies } from '../src/api/service.ts';
import type { Assessment, Level } from '../src/core/types.ts';
import placesData from '../src/data/chennai-places.json' with { type: 'json' };
import { fetchForecast, fetchForecastHistory, fetchReplay, fetchTerrain } from '../src/sources/open-meteo.ts';
import { fetchReservoirs } from '../src/sources/reservoirs.ts';
import { fetchCatchment } from '../src/sources/terrain-tiles.ts';

const PAUSE_MS = 1500;
const MICHAUNG = '2023-12-04';

const SPHERE = 'https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf';
const CITIZEN_MATTERS = 'https://citizenmatters.in/devastation-storm-chennai-cyclone-michaung-monsoon-flooding-36477';
const PTI = 'https://www.theweek.in/wire-updates/national/2023/12/07/mds3-tn-rains-situation.html';
const DECCAN_HERALD =
  'https://www.deccanherald.com/india/tamil-nadu/floating-cars-submerged-localities-chennai-battles-floods-in-the-wake-of-cyclone-michuang-2796547';

/** Localities named as flooded, with the report that names them. */
const DOCUMENTED: Record<string, string> = {
  Velachery: SPHERE,
  Pallikaranai: SPHERE,
  'West Tambaram': PTI,
  Mambalam: SPHERE,
  Mylapore: SPHERE,
  Kodambakkam: SPHERE,
  Nungambakkam: SPHERE,
  'Anna Nagar': SPHERE,
  Perungudi: SPHERE,
  Choolaimedu: SPHERE,
  Semmancheri: SPHERE,
  Pulianthope: SPHERE,
  Madipakkam: CITIZEN_MATTERS,
  Medavakkam: DECCAN_HERALD,
  Perambur: DECCAN_HERALD,
  Adyar: DECCAN_HERALD,
  Manali: PTI,
};

// GCC city disaster management plan, section 4.4. Match localities, not individual streets.
const FENGAL = '2024-11-30';
const gcc = 'https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134';
const fengalPlaces = Object.fromEntries([
  'Kolathur', 'Purasawalkkam', 'Mambalam', 'Royapuram', 'Korukkupettai',
  'Tiruvottiyur', 'Madipakkam', 'Pulianthope', 'Semmancheri',
].map(name => [name, gcc]));

interface Row {
  readonly name: string;
  readonly assessment: Assessment;
  readonly source?: string;
}

const LEVEL_ORDER: readonly Level[] = ['SEVERE', 'HIGH', 'WATCH', 'LOW'];

const deps: ServiceDependencies = {
  repository: new MemoryRepository(),
  fetchForecast,
  fetchReplay,
  fetchTerrain,
  fetchCatchment,
  fetchForecastHistory,
  fetchReservoirs,
  now: () => new Date(),
  newId: () => 'backtest',
};

/** Accept cached source adapters so a comparison can use exactly the same inputs in both runs. */
export async function runBacktest(date: string, sources: ServiceDependencies, pauseMs = PAUSE_MS) {
  const labels: Record<string, string> = date === MICHAUNG ? DOCUMENTED : date === FENGAL ? fengalPlaces : {};
  const rows: Row[] = [];
  for (const place of placesData.places) {
    const assessment = await assessPlace(sources, { lat: place.lat, lon: place.lon }, date);
    if (assessment.quality?.missing.length || assessment.windows.length !== 8 || assessment.from.slice(0, 10) !== date) {
      throw new Error('Incomplete replay for ' + place.name + ' on ' + date);
    }
    // Open-Meteo counts each elevation point against a per-minute limit.
    if (pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const source = labels[place.name];
    rows.push({ name: place.name, assessment, ...(source === undefined ? {} : { source }) });
  }
  rows.sort(
    (a, b) => LEVEL_ORDER.indexOf(a.assessment.level) - LEVEL_ORDER.indexOf(b.assessment.level) || a.name.localeCompare(b.name),
  );

  const documented = rows.filter((row) => row.source !== undefined);
  const flagged = documented.filter((row) => row.assessment.level === 'SEVERE' || row.assessment.level === 'HIGH');
  const missing = Object.keys(labels).filter((name) => !rows.some((row) => row.name === name));
  const counts = LEVEL_ORDER.map((level) => `${level} ${String(rows.filter((row) => row.assessment.level === level).length)}`).join(', ');

  const highOrSevere = rows.filter((row) => row.assessment.level === 'SEVERE' || row.assessment.level === 'HIGH').length;
  const missed = documented.filter((row) => !flagged.includes(row)).map((row) => row.name);
  const isMichaung = date === MICHAUNG;
  const guarded = rows.filter((row) => row.assessment.windows.some((window) => window.historyHits !== undefined));
  const changed = guarded.filter((row) => !row.assessment.windows.some((w) =>
    w.historyHits === undefined && (w.level === 'HIGH' || w.level === 'SEVERE')));

  const lines = [
    `# Backtest: ${isMichaung ? 'Cyclone Michaung, ' : ''}${date}`,
    '',
    `Vellam’s 48-hour replay for Chennai starts on ${date} and uses historical rainfall estimates.`,
    `Regenerate with \`npm run backtest -- ${date} --write\`.`,
    '',
    '## Result',
    '',
    `- Rules version **${RULES_VERSION}**. The [decision log](accuracy/decision-log.md) explains the history boundary check.`,
    `- IMD daily grid adjustments applied at ${rows.filter(r => r.assessment.provenance?.rain.imdDays).length} of ${rows.length} places. Hourly timing remains modelled. See [method and limitations](accuracy/imd.md).`,
    ...(rows.some(r => r.assessment.historyThrough)
      ? [`- The history check changed the overall warning for ${changed.length} of ${rows.length} localities${changed.length ? ' (' + changed.map((r) => r.name).join(', ') + ')' : ''}.`]
      : ['- This replay excludes the 2015 flood map because it contains observations from this event or later. Coarse historical rainfall can miss local peaks.']),
    `- Localities assessed: **${String(rows.length)}** (${counts}).`,
    ...(documented.length > 0
      ? [
          `- Documented as flooded, and in the list: **${String(documented.length)}**. Vellam rated **${String(flagged.length)}** of them HIGH or SEVERE.`,
          ...(missed.length > 0 ? [`- Missed: **${missed.join(', ')}**, rated below HIGH although documented as flooded.`] : []),
          `- Vellam rated ${highOrSevere} of the ${rows.length} localities HIGH or SEVERE. The other ${rows.length - documented.length} localities without verified labels cannot be assumed dry.`,
          isMichaung ? '- We used this storm to develop the history check. These results describe a replay on development data. Forecast accuracy, precision and the false alarm rate remain unknown.'
            : '- GCC section 4.4 lists the worst affected areas. Semmancherry is matched to Semmancheri and Kargil Nagar to its broader Tiruvottiyur locality. These are area matches, not verified street outcomes.',
          ...(missing.length > 0 ? [`- Documented but not in the locality list, so not assessed: ${missing.join(', ')}.`] : []),
        ]
      : ['- No list of flooded localities was collected for this date, so this replay shows how the levels spread, not how accurate they were.']),
    '',
    '## What this does and does not show',
    '',
    '- The replay uses rain from the historical record, so it tests how Vellam judges a place,',
    '  not how good the forecast was.',
    '- Each locality has one reference point. Near the flood-history cutoff, the model also checks',
    '  eight neighbouring points for past flooding. This cannot resolve every street.',
    '- A locality with no report is not a locality that stayed dry. Reports name the worst hit',
    '  places, so the table cannot measure false alarms.',
    '- Weather model estimates can differ from gauge readings.',
    '',
    '## Every locality',
    '',
    '| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |',
    '|---|---|---|---|---|',
    ...rows.map((row) => {
      const wettest = Math.max(...row.assessment.windows.map((w) => w.trailing24hMm));
      const factors = assessmentReasons(row.assessment).join('; ') || 'none';
      const documentedCell = row.source === undefined ? '' : `[yes](${row.source})`;
      return `| ${row.name} | ${row.assessment.level} | ${String(wettest)} mm | ${factors} | ${documentedCell} |`;
    }),
    '',
  ];

  const count = (level: Level) => rows.filter((r) => r.assessment.level === level).length;
  const summary = {
    date, version: RULES_VERSION, total: rows.length, severe: count('SEVERE'), high: count('HIGH'),
    watch: count('WATCH'), low: count('LOW'), alerts: highOrSevere,
    documented: documented.length, flagged: flagged.length, changed: changed.map((r) => r.name),
  };
  return { markdown: lines.join('\n'), summary };
}

export function writeBacktest({ markdown, summary }: Awaited<ReturnType<typeof runBacktest>>): void {
  writeFileSync(new URL(`../../docs/backtest-${summary.date}.md`, import.meta.url), markdown);
  if (summary.date === FENGAL || summary.date === MICHAUNG || summary.date === '2024-10-15') {
    writeFileSync(new URL(`../../web/src/replay-${summary.date}.json`, import.meta.url), JSON.stringify(summary, null, 2) + '\n');
  }
}

if (import.meta.main) {
  const date = process.argv.find((arg) => /^\d{4}-\d{2}-\d{2}$/.test(arg)) ?? MICHAUNG;
  const report = await runBacktest(date, deps);
  console.log(report.markdown);
  if (process.argv.includes('--write')) writeBacktest(report);
}

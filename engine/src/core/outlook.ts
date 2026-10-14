import type { Assessment, Evidence, HourlyRain, Level, LevelChances, Outlook } from './types.ts';

const LEVELS: readonly Level[] = ['LOW', 'WATCH', 'HIGH', 'SEVERE'];

export const ENSEMBLE_URL = 'https://open-meteo.com/en/docs/ensemble-api';

function rank(level: Level): number {
  return LEVELS.indexOf(level);
}

function chancesOf(levels: readonly Level[]): LevelChances {
  const share = (at: Level) => (levels.length === 0 ? 0 : Math.round((levels.filter((level) => rank(level) >= rank(at)).length / levels.length) * 100) / 100);
  return { WATCH: share('WATCH'), HIGH: share('HIGH'), SEVERE: share('SEVERE') };
}

/**
 * One rain series per ensemble member: the rain already fallen, which every member shares,
 * followed by that member's forecast. A member that does not cover the 48 hours ahead is
 * left out rather than padded with dry hours.
 */
export function memberSeries(
  series: readonly HourlyRain[],
  nowIndex: number,
  members: readonly ReadonlyMap<string, number>[],
  hoursAhead = 48,
): HourlyRain[][] {
  const needed = series.slice(nowIndex, nowIndex + hoursAhead).map((hour) => hour.time);
  return members
    .filter((member) => needed.every((time) => member.has(time)))
    .map((member) => series.map((hour, i) => (i < nowIndex ? hour : { time: hour.time, mm: member.get(hour.time) ?? 0 })));
}

/** The share of members reaching each level, window by window and over the whole period. */
export function outlookFrom(model: string, runs: readonly Assessment[]): Outlook | undefined {
  const first = runs[0];
  if (first === undefined) return undefined;
  return {
    model,
    members: runs.length,
    overall: chancesOf(runs.map((run) => run.level)),
    windows: first.windows.map((window, i) => ({
      start: window.start,
      chances: chancesOf(runs.map((run) => run.windows[i]?.level ?? 'LOW')),
    })),
  };
}

function percent(chance: number): string {
  return `${String(Math.round(chance * 100))}%`;
}

/** The chance of HIGH or worse in the first `hours` of the outlook. */
export function chanceWithin(outlook: Outlook, hours: number, at: 'WATCH' | 'HIGH' | 'SEVERE' = 'HIGH'): number {
  const windows = outlook.windows.slice(0, Math.max(1, Math.round(hours / 6)));
  return Math.max(0, ...windows.map((window) => window.chances[at]));
}

/**
 * Attaches the outlook and says what it means beside the forecast's own reasons. The level
 * stays the one the main forecast gives: the ensemble says how sure that is, it does not
 * overrule it.
 */
export function withOutlook(assessment: Assessment, outlook: Outlook): Assessment {
  const { overall, members, model } = outlook;
  const statement =
    overall.WATCH === 0
      ? `None of ${String(members)} runs of the ${model} reach WATCH here in the next 48 hours`
      : `Across ${String(members)} runs of the ${model}, ${percent(overall.WATCH)} reach WATCH or worse here in the next 48 hours, ${percent(overall.HIGH)} reach HIGH or worse and ${percent(overall.SEVERE)} reach SEVERE`;
  const evidence: Evidence = { source: 'ENSEMBLE', statement, link: ENSEMBLE_URL };
  const [rain, ...rest] = assessment.evidence;
  return { ...assessment, outlook, evidence: rain === undefined ? [evidence] : [rain, evidence, ...rest] };
}

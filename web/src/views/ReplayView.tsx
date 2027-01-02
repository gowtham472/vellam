import { ArrowRightIcon, CloudLightningIcon, WarningDiamondIcon } from '../icons.tsx';
import { useText } from '../i18n.ts';
import { STORMS } from '../storms.ts';
import fengal from '../replay-2024-11-30.json';
import michaung from '../replay-2023-12-04.json';
import october from '../replay-2024-10-15.json';

/** The storms that can be replayed, and a plain account of what the main replay shows. */
export function ReplayView() {
  const { t, language } = useText();
  return (
    <div className="stack">
      <header className="page-head page-head-art">
        <div>
          <h1>{t('replay')}</h1>
          <p className="lead">{t('replayIntro')}</p>
        </div>
        <img src="/illustrations/turn-back-time.svg" alt="" />
      </header>

      <ul className="storm-grid">
        {STORMS.map((storm) => (
          <li key={storm.date}>
            <a href={`#/replay/${storm.date}`}>
              <span className="storm-icon">
                <CloudLightningIcon weight="duotone" aria-hidden="true" />
              </span>
              <strong>{storm.name}</strong>
              <small>{storm.note}</small>
              <p>{storm.summary}</p>
              <span className="storm-open">
                {t('openReplay')} <ArrowRightIcon weight="bold" aria-hidden="true" />
              </span>
            </a>
          </li>
        ))}
      </ul>

      <section className="card">
        <div className="card-head">
          <h2>
            <WarningDiamondIcon weight="fill" aria-hidden="true" /> {t('replayResultTitle')}
          </h2>
        </div>
        {language !== 'en' && <p className="muted">{t('howNote')}</p>}
        <ul className="prose-list">
          <li>
            Using IMD daily totals with modelled hourly timing for Cyclone Michaung, VELLAM rated <strong>{michaung.severe}</strong> localities
            Severe, <strong>{michaung.high}</strong> High and <strong>{michaung.watch}</strong> Watch in the replay
            with rules {michaung.version}.
          </li>
          <li>
            The replay flagged <strong>{michaung.flagged} of {michaung.documented}</strong> localities where relief
            agencies or the press reported flooding. It also flagged {michaung.alerts} of {michaung.total} places overall.
          </li>
          <li>
            A single map pin can miss nearby streets. Near the edge of the historical flood zone, VELLAM now checks
            eight neighbouring points before rating very heavy rain.
          </li>
          <li>
            <strong>What this measures.</strong> We used this storm to refine the rules. To measure forecast accuracy
            and false alarms, we need forecasts saved before other storms and verified reports of both wet and dry streets.
          </li>
          <li>
            On 15 October 2024, the replay rated {october.high} High, {october.watch} Watch and {october.low} Low.
          </li>
        </ul>
        <a className="button button-outline" href="https://github.com/gowtham472/vellam/blob/main/docs/backtest-2023-12-04.md">
          Full table, locality by locality <ArrowRightIcon weight="bold" aria-hidden="true" />
        </a>
      </section>
    </div>
  );
}

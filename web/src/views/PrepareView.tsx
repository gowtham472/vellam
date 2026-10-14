import { CheckCircleIcon, DeviceMobileIcon, PhoneCallIcon } from '@phosphor-icons/react';
import { GUIDANCE_SOURCE, guidanceFor, HELPLINE_SOURCE, HELPLINES } from '../../../engine/src/core/guidance.ts';
import type { Level } from '../../../engine/src/core/types.ts';
import { AlertsForm } from '../components/AlertsForm.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { useText } from '../i18n.ts';
import { LEVEL } from '../level.ts';
import { latestAnswer } from '../offline.ts';
import { placeLink } from '../App.tsx';

const ORDER: readonly Level[] = ['WATCH', 'HIGH', 'SEVERE'];

/** What each level asks of a household, the numbers to call, and a way to be told. */
export function PrepareView() {
  const { t, levelName, helplineName, advice: adviceFor } = useText();
  const saved = latestAnswer();
  return (
    <div className="stack">
      <header className="page-head page-head-art">
        <div>
          <h1>{t('prepareTitle')}</h1>
          <p className="lead">{t('prepareIntro')}</p>
        </div>
        <img src="/illustrations/checklist.svg" alt="" />
      </header>

      {saved !== undefined && (
        <section className="card">
          <div className="card-head">
            <h2>
              <DeviceMobileIcon weight="fill" aria-hidden="true" /> {t('offlineTitle')}
            </h2>
          </div>
          <p className="muted">{t('offlineText')}</p>
          <a className="button button-outline" href={placeLink(saved.point.lat, saved.point.lon)}>
            {t('offlineOpen')}: {saved.title}, {levelName(saved.view.assessment.level)}
          </a>
        </section>
      )}

      <div className="level-grid">
        {ORDER.map((level) => {
          const advice = adviceFor(level, guidanceFor(level));
          const LevelIcon = LEVEL[level].icon;
          return (
            <section key={level} className="level-card" style={{ borderTopColor: LEVEL[level].colour }}>
              <div className="level-card-head">
                <Mascot mood={LEVEL[level].mood} size={72} />
                <div>
                  <span className="pill" style={{ background: LEVEL[level].colour }}>
                    <LevelIcon weight="fill" aria-hidden="true" /> {levelName(level)}
                  </span>
                  <h2>{advice.headline}</h2>
                </div>
              </div>
              <ul className="actions">
                {advice.actions.map((action) => (
                  <li key={action}>
                    <CheckCircleIcon weight="fill" aria-hidden="true" style={{ color: LEVEL[level].colour }} />
                    {action}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="muted">
        Based on the <a href={GUIDANCE_SOURCE}>National Disaster Management Authority</a>'s flood guidance.
      </p>

      <section className="card">
        <div className="card-head">
          <h2>
            <PhoneCallIcon weight="fill" aria-hidden="true" /> {t('helplines')}
          </h2>
        </div>
        <p className="muted">{t('helplinesIntro')}</p>
        <div className="helplines">
          {HELPLINES.map((line) => (
            <a key={line.number} href={`tel:${line.number}`} className="helpline">
              <strong>{line.number}</strong>
              <span>{helplineName(line)}</span>
            </a>
          ))}
        </div>
        <p className="muted">
          112 and 1078 answer anywhere in India. 1070 and 1913 are from the{' '}
          <a href={HELPLINE_SOURCE}>Tamil Nadu State Disaster Management Authority</a> directory; 1913 is Chennai's own line.
        </p>
      </section>

      <AlertsForm />
    </div>
  );
}

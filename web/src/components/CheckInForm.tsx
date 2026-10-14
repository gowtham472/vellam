import { HandHeartIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import type { Point } from '../../../engine/src/core/types.ts';
import { api } from '../api.ts';
import { useText } from '../i18n.ts';

/**
 * Starts check-ins for a vulnerable person on this street. The link that marks them safe is
 * shown once here and sent in every prompt; nothing about the person is asked for.
 */
export function CheckInForm({ point }: { point: Point }) {
  const { t } = useText();
  const [email, setEmail] = useState('');
  const [backup, setBackup] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; link?: string }>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setResult(undefined);
    api
      .checkIn(point, email, backup)
      .then(
        (created) => {
          setResult({ ok: true, text: created.message, link: `${location.origin}/#/safe/${created.id}/${created.token}` });
          setEmail('');
          setBackup('');
        },
        (reason: unknown) => {
          setResult({ ok: false, text: reason instanceof Error ? reason.message : String(reason) });
        },
      )
      .finally(() => {
        setSending(false);
      });
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>
          <HandHeartIcon weight="fill" aria-hidden="true" /> {t('checkInTitle')}
        </h2>
      </div>
      <p className="muted">{t('checkInText')}</p>
      <form className="checkin-form" onSubmit={submit}>
        <input
          type="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          placeholder={t('checkInEmail')}
          aria-label={t('checkInEmail')}
        />
        <input
          type="email"
          value={backup}
          onChange={(event) => {
            setBackup(event.target.value);
          }}
          placeholder={t('checkInBackup')}
          aria-label={t('checkInBackup')}
        />
        <button type="submit" className="button button-solid" disabled={sending}>
          <PaperPlaneTiltIcon weight="fill" aria-hidden="true" /> {t('checkInButton')}
        </button>
      </form>
      {result !== undefined && (
        <div className={result.ok ? 'notice' : 'notice notice-error'}>
          <p>{result.text}</p>
          {result.link !== undefined && (
            <p>
              {t('checkInKeep')} <a href={result.link}>{result.link}</a>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

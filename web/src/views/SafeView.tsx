import { CheckCircleIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { api } from '../api.ts';
import { Mascot } from '../components/Mascot.tsx';
import { useText } from '../i18n.ts';

/**
 * Where a check-in prompt's link leads. Marking the person safe takes a press of the button,
 * not just opening the page, because mail scanners open links in emails on their own.
 */
export function SafeView({ id, token }: { id?: string; token?: string }) {
  const { t } = useText();
  const [result, setResult] = useState<{ ok: boolean; text: string }>();
  const [sending, setSending] = useState(false);

  if (id === undefined || token === undefined) {
    return (
      <div className="empty">
        <Mascot mood="dizzy" size={140} />
        <p className="notice notice-error">{t('safeMissing')}</p>
      </div>
    );
  }

  const answer = (action: 'safe' | 'remove') => {
    setSending(true);
    api
      .answerCheckIn(id, token, action)
      .then(
        (body) => {
          setResult({ ok: true, text: body.message });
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
    <div className="stack safe-page">
      <header className="page-head">
        <Mascot mood={result?.ok === true ? 'wink' : 'watch'} size={120} />
        <div>
          <h1>{t('safeTitle')}</h1>
          <p className="lead">{t('safeText')}</p>
        </div>
      </header>
      {result === undefined ? (
        <div className="safe-actions">
          <button type="button" className="button button-solid" disabled={sending} onClick={() => answer('safe')}>
            <CheckCircleIcon weight="fill" aria-hidden="true" /> {t('safeButton')}
          </button>
          <button type="button" className="button button-outline" disabled={sending} onClick={() => answer('remove')}>
            <TrashIcon weight="bold" aria-hidden="true" /> {t('safeRemove')}
          </button>
        </div>
      ) : (
        <p className={result.ok ? 'notice' : 'notice notice-error'}>{result.text}</p>
      )}
    </div>
  );
}

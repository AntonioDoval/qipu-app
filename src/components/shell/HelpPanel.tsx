'use client';

// Settings → Help and suggestions (2026-12-17): the tour and the Getting started list again, a link to the user guide (/guide, in a new tab)
// and a short form to send a comment or suggestion. Only the message, and the name and email if
// given, are kept; the developer reads them at /admin.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData } from '@/data';
import { useOnboarding } from '@/components/onboarding/OnboardingProvider';
import { Loader2, OpenExternalIcon, RefreshCw } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toaster';

const LABEL = 'font-mono text-[10.5px] uppercase tracking-wider text-sage';
const FIELD = 'w-full rounded-md border border-dust bg-surface px-3 py-1.5 text-[14px] outline-none placeholder:text-stone focus:border-accent2';

export function HelpPanel({ onLeave }: { onLeave: () => void }) {
  const t = useTranslations('settings.help');
  const { toast } = useToast();
  const { startTour, showList } = useOnboarding();
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await getData().sendFeedback({ message, name, email });
      setMessage('');
      setName('');
      setEmail('');
      toast(t('sent'));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex max-w-[30rem] flex-col gap-6">
      <section aria-labelledby="qipu-tour" className="flex flex-col gap-2">
        <h4 id="qipu-tour" className="text-[14px] font-medium">
          {t('tourTitle')}
        </h4>
        <p className="text-[13px] text-sage">{t('tourText')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onLeave();
              startTour();
            }}
            className="flex w-fit items-center gap-1.5 rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] text-ink hover:border-stone"
          >
            <RefreshCw size={14} className="text-sage" /> {t('tourAgain')}
          </button>
          <button
            type="button"
            onClick={() => {
              onLeave();
              showList();
            }}
            className="rounded-md px-2 py-1.5 text-[13px] text-sage hover:text-ink"
          >
            {t('showList')}
          </button>
        </div>
      </section>

      <section aria-labelledby="qipu-guide" className="flex flex-col gap-2 border-t border-sand pt-5">
        <h4 id="qipu-guide" className="text-[14px] font-medium">
          {t('guideTitle')}
        </h4>
        <p className="text-[13px] text-sage">{t('guideText')}</p>
        <a
          href="/guide"
          target="_blank"
          rel="noopener"
          className="font-ui flex w-fit items-center gap-1.5 rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] text-ink hover:border-stone"
        >
          {t('guideOpen')} <OpenExternalIcon size={14} className="text-sage" />
        </a>
      </section>

      <form onSubmit={(e) => void send(e)} aria-labelledby="qipu-feedback" className="flex flex-col gap-3 border-t border-sand pt-5">
        <h4 id="qipu-feedback" className="text-[14px] font-medium">
          {t('feedbackTitle')}
        </h4>
        <label className="flex flex-col gap-1">
          <span className={LABEL}>{t('message')}</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            maxLength={5000}
            rows={5}
            className={`${FIELD} min-h-[110px] resize-y py-2 leading-relaxed`}
          />
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 flex-col gap-1">
            <span className={LABEL}>{t('name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="name" className={FIELD} />
          </label>
          <label className="flex flex-1 flex-col gap-1">
            <span className={LABEL}>{t('email')}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={320}
              autoComplete="email"
              className={FIELD}
            />
          </label>
        </div>
        {failed && (
          <p role="alert" className="text-[13px] text-danger">
            {t('failed')}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !message.trim()}
          className="flex w-fit items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
        >
          {busy && <Loader2 size={14} className="animate-spin" />} {t('send')}
        </button>
      </form>
    </div>
  );
}

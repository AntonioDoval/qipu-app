'use client';

// The homepage, seen before signing in: what Qipu is, in a few plain lines, and the way in.
// Sign in with Google only (decided 2026-11-25): Qipu keeps PDFs in the user's Google Drive.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { signInWithGoogle } from '@/lib/google/driveAuth';
import { PublicFrame } from './PublicFrame';

const FEATURES = ['library', 'reading', 'notes', 'files'] as const;

export function HomePage({ failed }: { failed?: boolean }) {
  const t = useTranslations('home');
  const tAuth = useTranslations('auth');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(failed ? tAuth('authError') : null);

  const signIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle(); // leaves the page for Google's sign-in
    } catch (e) {
      setError(e instanceof Error ? e.message : tAuth('authError'));
      setLoading(false);
    }
  };

  return (
    <PublicFrame>
      <section className="flex max-w-[640px] flex-col gap-6 pb-16 pt-10 md:pt-20">
        <h1 className="font-display text-[38px] font-medium leading-[1.1] tracking-tight text-balance md:text-[52px]">{t('title')}</h1>
        <p className="text-[17px] leading-relaxed text-sage">{t('lead')}</p>
        <div className="flex flex-col items-start gap-3">
          <button
            type="button"
            onClick={() => void signIn()}
            disabled={loading}
            className="flex items-center gap-2.5 rounded-md bg-ink px-5 py-2.5 text-[14.5px] text-paper hover:opacity-90 disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {tAuth('signInWithGoogle')}
          </button>
          <p className="text-[12.5px] text-stone">{t('testing')}</p>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>
      </section>

      <section aria-label={t('featuresLabel')} className="grid gap-x-10 gap-y-8 border-t border-sand py-12 sm:grid-cols-2">
        {FEATURES.map((f, i) => (
          <div key={f} className="flex flex-col gap-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-stone">
              {String(i + 1).padStart(2, '0')} · {t(`${f}Title`)}
            </p>
            <p className="text-[14.5px] leading-relaxed">{t(`${f}Text`)}</p>
          </div>
        ))}
      </section>

      <p className="border-t border-sand py-10 text-[13.5px] italic leading-relaxed text-sage">{t('name')}</p>
    </PublicFrame>
  );
}

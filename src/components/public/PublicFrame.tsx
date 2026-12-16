'use client';

// The frame of the pages seen before signing in (homepage, privacy): name with "Hecho en Argentina",
// language, footer. The homepage shows its name big in the page itself, so its header keeps only
// "Hecho en Argentina" (hideName, decided 2026-12-16); the privacy page keeps the name as a way home.

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { locales } from '@/i18n/locales';
import { useLocaleSwitch } from '@/components/i18n/LocaleProvider';
import { OPERATOR } from './operator';
import { MadeInArgentina } from './home/MadeInArgentina';

export function PublicFrame({ children, hideName }: { children: React.ReactNode; hideName?: boolean }) {
  const t = useTranslations('public');
  const { locale, setLocale } = useLocaleSwitch();

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-6 py-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {!hideName && (
            <Link href="/" className="font-display text-[22px] font-semibold tracking-tight">
              Qipu
            </Link>
          )}
          <MadeInArgentina />
        </div>
        <nav aria-label={t('language')} className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider">
          {locales.map((l, i) => (
            <span key={l} className="flex items-center gap-1">
              {i > 0 && <span className="text-dust">/</span>}
              <button
                type="button"
                lang={l}
                onClick={() => setLocale(l)}
                aria-pressed={locale === l}
                className="rounded px-1 py-0.5 text-stone hover:text-ink aria-pressed:text-ink"
              >
                {l}
              </button>
            </span>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1120px] flex-1 px-6">{children}</main>

      <footer className="mx-auto w-full max-w-[1120px] px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-sand py-6 text-[12.5px] text-sage">
          <span>Qipu · {t('inTesting')}</span>
          <Link href="/privacy" className="hover:text-ink">
            {t('privacy')}
          </Link>
          <a href={`mailto:${OPERATOR.email}`} className="hover:text-ink">
            {t('contact')}
          </a>
          <span className="ml-auto text-stone">{OPERATOR.name}</span>
        </div>
      </footer>
    </div>
  );
}

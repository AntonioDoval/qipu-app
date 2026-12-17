'use client';

// The frame of the pages seen before signing in (homepage, privacy): name with "Hecho en Argentina",
// language, footer. The header stays at the top while the page scrolls (2026-12-17), so the
// language can be changed anywhere. The homepage shows its name big in the page itself, so its
// header shows the name only once that big name has scrolled away (showName); the privacy page
// always shows it, as a way home. The language is chosen from a globe button's menu, which lists
// each language in its own words (more languages will come), and a sun / moon button next to it
// switches between light and dark.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LOCALE_NAMES, locales } from '@/i18n/locales';
import { useLocaleSwitch } from '@/components/i18n/LocaleProvider';
import { Popover } from '@/components/ui/Popover';
import { Check, ChevronDown, LanguageIcon, MoonIcon, SunIcon } from '@/components/ui/icons';
import { useThemeChoice } from '@/components/theme/useTheme';
import { OPERATOR } from './operator';
import { MadeInArgentina } from './home/MadeInArgentina';

function LanguageMenu() {
  const t = useTranslations('public');
  const { locale, setLocale } = useLocaleSwitch();
  return (
    <Popover
      align="right"
      buttonLabel={`${t('language')}: ${LOCALE_NAMES[locale]}`}
      title={t('language')}
      buttonClassName="flex h-9 items-center gap-1 rounded-full px-2.5 text-stone hover:bg-sand/60 hover:text-ink aria-expanded:bg-sand/60 aria-expanded:text-ink"
      panelClassName="w-44 !p-1.5"
      button={() => (
        <>
          <LanguageIcon size={19} aria-hidden="true" />
          <ChevronDown size={13} aria-hidden="true" />
        </>
      )}
    >
      {(close) => (
        <ul aria-label={t('language')} className="flex flex-col">
          {locales.map((l) => (
            <li key={l}>
              <button
                type="button"
                lang={l}
                aria-pressed={locale === l}
                onClick={() => {
                  setLocale(l);
                  close();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-[14px] text-ink hover:bg-sand/60"
              >
                {LOCALE_NAMES[l]}
                {locale === l && <Check size={16} aria-hidden="true" className="text-sage" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}

/**
 * Light or dark, in one click: the moon shows on a light page (to go dark), the sun on a dark one.
 * Both icons are in the page and CSS shows the right one, so it never flickers while loading; the
 * choice is remembered in this browser, as in Settings → Theme.
 */
function ThemeToggle() {
  const t = useTranslations('public');
  const [, setChoice] = useThemeChoice();
  const flip = () => setChoice(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  return (
    <button
      type="button"
      onClick={flip}
      className="flex h-9 w-9 items-center justify-center rounded-full text-stone hover:bg-sand/60 hover:text-ink"
    >
      <span className="contents [[data-theme=dark]_&]:hidden">
        <MoonIcon size={19} aria-hidden="true" />
        <span className="sr-only">{t('themeToDark')}</span>
      </span>
      <span className="hidden [[data-theme=dark]_&]:contents">
        <SunIcon size={19} aria-hidden="true" />
        <span className="sr-only">{t('themeToLight')}</span>
      </span>
    </button>
  );
}

export function PublicFrame({ children, showName = true }: { children: React.ReactNode; showName?: boolean }) {
  const t = useTranslations('public');
  const [scrolled, setScrolled] = useState(false);

  // Once the page has moved, the header gets a line under it, to sit apart from what scrolls below.
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 4);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-paper text-ink">
      <div
        className={`sticky top-0 z-40 border-b bg-paper/90 backdrop-blur transition-colors duration-300 ${scrolled ? 'border-sand' : 'border-transparent'}`}
      >
        <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center">
            <Link
              href="/"
              aria-hidden={!showName}
              tabIndex={showName ? undefined : -1}
              className={`overflow-hidden whitespace-nowrap font-display text-[22px] font-semibold tracking-tight transition-[max-width,opacity,margin] duration-300 ease-out motion-reduce:transition-none ${
                showName ? 'mr-3 max-w-[90px] opacity-100' : 'mr-0 max-w-0 opacity-0'
              }`}
            >
              Qipu
            </Link>
            <MadeInArgentina />
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <LanguageMenu />
          </div>
        </header>
      </div>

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

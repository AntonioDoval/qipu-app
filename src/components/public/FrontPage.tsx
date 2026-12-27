'use client';

// The front page in the visitor's language. It is made in advance in Spanish; for another language
// Qipu's name covers it until it has changed (lib/opening.ts), so nobody sees the change.

import { useLayoutEffect, useSyncExternalStore } from 'react';
import { LocaleProvider } from '@/components/i18n/LocaleProvider';
import { ToastProvider } from '@/components/ui/Toaster';
import { defaultLocale } from '@/i18n/locales';
import { browserLocale } from '@/lib/locale';
import { OPENING } from '@/lib/opening';
import { HomePage } from './HomePage';

const never = () => () => undefined;
const signInFailed = () => new URLSearchParams(window.location.search).get('error') === 'auth';

/** Uncovers the page, once it is in the visitor's language. */
function Uncover({ ready }: { ready: boolean }) {
  useLayoutEffect(() => {
    if (ready) document.documentElement.removeAttribute(OPENING);
  }, [ready]);
  return null;
}

export function FrontPage() {
  // As it was made (Spanish, nothing failed) for the first instant; then as this browser says.
  const here = useSyncExternalStore(never, () => true, () => false);
  const locale = useSyncExternalStore(never, browserLocale, () => defaultLocale);
  const failed = useSyncExternalStore(never, signInFailed, () => false);
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    // key: the page starts over when what the browser says is not how it was made.
    <LocaleProvider key={`${locale} ${failed}`} initialLocale={locale}>
      <ToastProvider>
        <HomePage failed={failed} />
      </ToastProvider>
      <Uncover ready={here} />
    </LocaleProvider>
  );
}

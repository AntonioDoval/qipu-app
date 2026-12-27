'use client';

// The way into the app's screens. They are made in advance, the same for everybody, so this decides
// in the browser what the server used to: the language, and whether someone is signed in (if not, to
// the front page). Until then, and until the library has loaded, there is only Qipu's name (Splash),
// which needs no language.
//
// It asks once, when Qipu opens. A session that ends later never closes what is being written.
// Without a connection it says so and keeps asking: it never signs anyone out by itself, because the
// library in this browser may have work that is not in Drive yet.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { LocaleProvider } from '@/components/i18n/LocaleProvider';
import { signedIn } from '@/lib/auth';
import { goToFrontPage } from '@/lib/leaving';
import { browserLocale } from '@/lib/locale';
import { SAMPLE_MODE } from '@/lib/sampleMode';
import { Splash } from './Splash';
import { LiftSplash } from './SplashUntilLoaded';

/** Asking takes this long at most before saying so (it goes on asking). */
const SAY_AFTER_MS = 4_000;
const ASK_AGAIN_MS = 5_000;

const never = () => () => undefined;

export function SignInGate({ children }: { children: React.ReactNode }) {
  // Null in the page made in advance; the browser's language once it is on screen.
  const locale = useSyncExternalStore(never, browserLocale, () => null);
  const [state, setState] = useState<'asking' | 'waiting' | 'in'>(SAMPLE_MODE ? 'in' : 'asking');
  const [opened, setOpened] = useState(false);
  const lift = useCallback(() => setOpened(true), []);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const answer = await signedIn();
    asking.current = false;
    if (answer === 'yes') setState('in');
    else if (answer === 'no') goToFrontPage();
    else setState((s) => (s === 'in' ? s : 'waiting'));
  }, []);

  useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (state === 'in') return;
    const first = setTimeout(() => void ask(), 0);
    const say = setTimeout(() => setState((s) => (s === 'asking' ? 'waiting' : s)), SAY_AFTER_MS);
    const again = setInterval(() => void ask(), ASK_AGAIN_MS);
    const back = () => void ask();
    window.addEventListener('online', back);
    return () => {
      clearTimeout(first);
      clearTimeout(say);
      clearInterval(again);
      window.removeEventListener('online', back);
    };
  }, [state, ask]);

  // The splash keeps its place here all along, so it neither blinks nor starts over on the way in.
  return (
    <>
      {locale && state !== 'asking' && (
        <LocaleProvider initialLocale={locale}>
          {state === 'in' ? <LiftSplash.Provider value={lift}>{children}</LiftSplash.Provider> : <NoConnection onRetry={() => void ask()} />}
        </LocaleProvider>
      )}
      {!opened && (!locale || state !== 'waiting') && <Splash />}
    </>
  );
}

function NoConnection({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('noConnection');
  const tCommon = useTranslations('common');
  return (
    <div className="flex h-dvh items-center justify-center bg-paper px-6 text-ink">
      <div role="status" className="flex max-w-[380px] flex-col items-start gap-3">
        <h1 className="font-display text-[22px] font-medium">{t('title')}</h1>
        <p className="text-[14px]">{t('body')}</p>
        <button type="button" onClick={onRetry} className="rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90">
          {tCommon('retry')}
        </button>
      </div>
    </div>
  );
}

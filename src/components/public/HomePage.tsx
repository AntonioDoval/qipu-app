'use client';

// The homepage, seen before signing in (redesigned 2026-12-16): the name big, "Atando ideas", what
// Qipu is, Continue with Google, and a shiny tilted window going through Qipu's screens on its own;
// then a "canvas" of mixed sample items, tied by citations, links, highlights and tags, sliding by
// without end; then the process on one thread, told while scrolling, with a still picture of each
// part of Qipu (2026-12-17); the tools it works with, as a flow in and out of Qipu; "Try it now",
// online or (soon) on the desktop; and the origin of the name. Only the top window, the canvas and
// the dots of the tools' flow move on their own.
// Sign in with Google only (decided 2026-11-25): Qipu keeps PDFs in the user's Google Drive.
// Google also reads this page when the app is published: it must say what Qipu does and link to
// the privacy policy (the footer does).

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { BrowserIcon, DesktopIcon } from '@/components/ui/icons';
import { signInWithGoogle } from '@/lib/google/driveAuth';
import { PublicFrame } from './PublicFrame';
import { GoogleButton } from './home/GoogleButton';
import { HeroShowcase } from './home/HeroShowcase';
import { Network } from './home/Network';
import { ProcessStory } from './home/ProcessStory';
import { ToolsFlow } from './home/ToolsFlow';

/** The tools section is hidden for now (decided 2026-12-17); set to true to show it again. */
const SHOW_TOOLS = false;

/** A section's title and short lead, centred over what follows. */
function CenteredHead({ id, title, lead }: { id: string; title: string; lead: string }) {
  return (
    <div className="mx-auto flex max-w-[680px] flex-col gap-3 text-center">
      <h2 id={id} className="font-display text-[30px] font-medium leading-tight tracking-tight md:text-[38px]">
        {title}
      </h2>
      <p className="text-[15.5px] leading-relaxed text-sage md:text-[17px]">{lead}</p>
    </div>
  );
}

function SoonBadge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-sand px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-sage">{children}</span>;
}

export function HomePage({ failed }: { failed?: boolean }) {
  const t = useTranslations('home');
  const tAuth = useTranslations('auth');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(failed ? tAuth('authError') : null);
  // The header shows the name once the big one has gone up under it.
  const bigName = useRef<HTMLHeadingElement>(null);
  const [nameGone, setNameGone] = useState(false);
  useEffect(() => {
    const el = bigName.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNameGone(!e.isIntersecting && e.boundingClientRect.top < 0), {
      rootMargin: '-64px 0px 0px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
    <PublicFrame showName={nameGone}>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 pb-16 pt-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-12 md:pb-24 md:pt-10">
        <div className="flex flex-col gap-5">
          <div>
            <h1
              ref={bigName}
              className="font-display text-[96px] font-semibold leading-[0.95] tracking-tight sm:text-[128px] md:text-[150px]"
            >
              Qipu
            </h1>
            <p className="mt-5 font-display text-[30px] sm:mt-7 font-medium leading-tight tracking-tight sm:text-[38px]">{t('title')}</p>
          </div>
          <p className="max-w-[520px] text-[17px] leading-relaxed text-sage">{t('lead')}</p>
          <div className="flex flex-col items-start gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <GoogleButton label={tAuth('signInWithGoogle')} loading={loading} onClick={() => void signIn()} />
              <span
                aria-disabled="true"
                className="inline-flex h-11 cursor-default items-center gap-2 rounded-full border border-dust px-4 text-[14px] text-sage"
              >
                <DesktopIcon size={17} />
                {t('desktopButton')}
                <SoonBadge>{t('soon')}</SoonBadge>
              </span>
            </div>
            <p className="text-[12.5px] text-stone">{t('testing')}</p>
            {error && (
              <p role="alert" className="text-[13px] text-danger">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="mx-auto w-full max-w-[560px] px-2 sm:px-6">
          <HeroShowcase />
        </div>
      </section>

      {/* ── Everything tied together: a sliding "canvas" of sample items ─── */}
      <section className="border-t border-sand py-12 md:py-16">
        <Network />
      </section>

      {/* ── The process on one thread, told while scrolling ─────────────── */}
      <section aria-labelledby="qh-process" className="border-t border-sand py-14 md:py-20">
        <h2 id="qh-process" className="text-center font-display text-[30px] font-medium leading-tight tracking-tight md:text-[38px]">
          {t('processTitle')}
        </h2>
        <ProcessStory />
      </section>

      {/* ── Works with other tools: what comes in, what goes out (hidden for now, 2026-12-17) ── */}
      {SHOW_TOOLS && (
        <section aria-labelledby="qh-tools" className="border-t border-sand py-14 md:py-20">
          <CenteredHead id="qh-tools" title={t('tools.title')} lead={t('tools.lead')} />
          <ToolsFlow />
          <p className="mt-8 text-center text-[12px] text-stone">{t('tools.trademarks')}</p>
        </section>
      )}

      {/* ── Try it now: online today, desktop soon ───────────────────────── */}
      <section aria-labelledby="qh-try" className="border-t border-sand py-14 md:py-20">
        <h2 id="qh-try" className="text-center font-display text-[30px] font-medium leading-tight tracking-tight md:text-[38px]">
          {t('try.title')}
        </h2>
        <div className="mx-auto mt-9 grid max-w-[920px] gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-sand bg-surface p-7 md:p-8">
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-stone">
              <BrowserIcon size={18} aria-hidden="true" className="text-sage" />
              {t('try.webEyebrow')}
            </span>
            <h3 className="font-display text-[24px] font-medium leading-tight md:text-[28px]">{t('try.webTitle')}</h3>
            <p className="text-[15px] leading-relaxed text-sage">{t('try.webText')}</p>
            <div className="mt-auto flex flex-col items-start gap-2.5 pt-3">
              <GoogleButton label={tAuth('signInWithGoogle')} loading={loading} onClick={() => void signIn()} />
              <p className="text-[12.5px] leading-snug text-stone">{t('testing')}</p>
              {error && (
                <p role="alert" className="text-[13px] text-danger">
                  {error}
                </p>
              )}
            </div>
          </div>
          {/* Not out yet: on hover (or keyboard focus) the card fades and says so. */}
          <div
            tabIndex={0}
            className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl bg-cream p-7 outline-none focus-visible:ring-2 focus-visible:ring-dust md:p-8"
          >
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-stone">
              <DesktopIcon size={18} aria-hidden="true" className="text-sage" />
              {t('try.desktopEyebrow')}
              <SoonBadge>{t('soon')}</SoonBadge>
            </span>
            <h3 className="font-display text-[24px] font-medium leading-tight md:text-[28px]">{t('desktopTitle')}</h3>
            <p className="text-[15px] leading-relaxed text-sage">{t('desktopText')}</p>
            <div className="mt-auto flex flex-wrap gap-2.5 pt-3">
              {(['windows', 'mac'] as const).map((os) => (
                <span
                  key={os}
                  aria-disabled="true"
                  className="inline-flex h-11 cursor-default items-center rounded-full border border-dust bg-paper px-5 text-[14px] text-stone"
                >
                  {t(`desktopFor.${os}`)}
                </span>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-cream/80 opacity-0 backdrop-blur-[2px] transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              <span className="rounded-full bg-ink px-5 py-2.5 text-[15px] text-paper shadow-lg">{t('try.desktopSoon')}</span>
            </div>
            <span className="sr-only">{t('try.desktopSoon')}</span>
          </div>
        </div>
      </section>

      {/* ── The name ─────────────────────────────────────────────────────── */}
      <section
        aria-labelledby="qh-name"
        className="grid gap-6 border-t border-sand py-14 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-14 md:py-20"
      >
        <h2 id="qh-name" className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px]">
          {t('nameTitle')}
        </h2>
        <p className="text-[16px] italic leading-relaxed text-sage">{t('name')}</p>
      </section>
    </PublicFrame>
  );
}

'use client';

// The homepage, seen before signing in (redesigned 2026-12-16): the name big, "Atando ideas", what
// Qipu is, Continue with Google, and a shiny tilted window going through Qipu's screens on its own;
// then the process as a khipu that ties itself, every type of item, who it is for, a still picture
// of each screen, the tools it works with, the desktop version (coming), and the origin of the name. Only the top window and the
// khipu move (decided 2026-12-16).
// Sign in with Google only (decided 2026-11-25): Qipu keeps PDFs in the user's Google Drive.
// Google also reads this page when the app is published: it must say what Qipu does and link to
// the privacy policy (the footer does).

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DesktopIcon, ITEM_ICONS, KIND_COLORS, KIND_ICONS } from '@/components/ui/icons';
import type { ItemKind } from '@/data/types';
import { signInWithGoogle } from '@/lib/google/driveAuth';
import { PublicFrame } from './PublicFrame';
import { GoogleButton } from './home/GoogleButton';
import { HeroShowcase } from './home/HeroShowcase';
import { Khipu } from './home/Khipu';
import { DEMO_COMPONENTS, DEMOS } from './home/Demos';

const STEPS = ['save', 'read', 'annotate', 'analyse', 'write'] as const;

const KINDS: { kind: ItemKind; types: string[]; soon?: string[]; more?: boolean }[] = [
  { kind: 'bibliography', types: ['book', 'chapter', 'article-journal', 'thesis', 'report', 'paper-conference'], more: true },
  { kind: 'source', types: ['interview', 'document', 'archival', 'webpage', 'image'], more: true },
  { kind: 'note', types: ['note', 'matrix'], soon: ['canvas'] },
];

/** Who Qipu is for, each with the icon of the kind of work they do most (always neutral colour). */
const AUDIENCES = [
  { key: 'students', icon: 'bibliography/thesis' },
  { key: 'teachers', icon: 'bibliography/paper-conference' },
  { key: 'researchers', icon: 'source/archival' },
  { key: 'journalists', icon: 'source/interview' },
] as const;

/** The tools Qipu works with, as it does today (docs/overview.md): names, not logos. */
const TOOLS = ['zotero', 'paperpile', 'drive', 'docs', 'word', 'obsidian', 'pdf', 'csl'] as const;

/** A section's title and short lead, as on the rest of the page. */
function SectionHead({ id, title, lead }: { id: string; title: string; lead: string }) {
  return (
    <div className="flex max-w-[640px] flex-col gap-3">
      <h2 id={id} className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px]">
        {title}
      </h2>
      <p className="text-[15.5px] leading-relaxed text-sage">{lead}</p>
    </div>
  );
}

function SoonBadge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-sand px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-sage">{children}</span>;
}

export function HomePage({ failed }: { failed?: boolean }) {
  const t = useTranslations('home');
  const tAuth = useTranslations('auth');
  const tTypes = useTranslations('types');
  const tKinds = useTranslations('kinds');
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
    <PublicFrame hideName>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 pb-16 pt-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-12 md:pb-24 md:pt-10">
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="font-display text-[96px] font-semibold leading-[0.95] tracking-tight sm:text-[128px] md:text-[150px]">Qipu</h1>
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

      {/* ── The process, hanging from a khipu ────────────────────────────── */}
      <section aria-labelledby="qh-process" className="border-t border-sand py-14 md:py-20">
        <Khipu
          heading={
            <h2 id="qh-process" className="text-center font-display text-[30px] font-medium leading-tight tracking-tight md:text-[38px]">
              {t('processTitle')}
            </h2>
          }
          labels={STEPS.map((s) => t(`steps.${s}`))}
          className="mx-auto w-full max-w-[720px]"
        />
      </section>

      {/* ── Every type of item ───────────────────────────────────────────── */}
      <section aria-label={t('typesLabel')} className="border-t border-sand py-14 md:py-20">
        <div className="grid gap-4 md:grid-cols-3">
          {KINDS.map(({ kind, types, soon, more }) => {
            const KindIcon = KIND_ICONS[kind];
            return (
              <div key={kind} className="flex flex-col gap-4 rounded-xl border border-sand bg-surface p-6">
                <div className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-2">
                    <KindIcon size={18} className={KIND_COLORS[kind]} />
                    <span className="font-display text-[20px] font-medium">{tKinds(kind)}</span>
                  </span>
                  <span className="text-[13.5px] leading-relaxed text-sage">{t(`kinds.${kind}`)}</span>
                </div>
                <ul className="flex flex-col gap-2 border-t border-sand pt-4 text-[14px]">
                  {types.map((type) => {
                    const Icon = ITEM_ICONS[`${kind}/${type}`];
                    return (
                      <li key={type} className="flex items-center gap-2.5">
                        <Icon size={15} className={KIND_COLORS[kind]} aria-hidden="true" />
                        {tTypes(type)}
                      </li>
                    );
                  })}
                  {soon?.map((type) => {
                    const Icon = ITEM_ICONS[`${kind}/${type}`];
                    return (
                      <li key={type} className="flex items-center gap-2.5 text-stone">
                        <Icon size={15} aria-hidden="true" />
                        {tTypes(type)}
                        <SoonBadge>{t('soon')}</SoonBadge>
                      </li>
                    );
                  })}
                  {more && <li className="pl-[25px] text-[14px] italic text-sage">{t('andMore')}</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Who it's for ───────────────────────────────────────────────── */}
      <section aria-labelledby="qh-for" className="border-t border-sand py-14 md:py-20">
        <SectionHead id="qh-for" title={t('for.title')} lead={t('for.lead')} />
        <ul className="mt-9 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map(({ key, icon }) => {
            const Icon = ITEM_ICONS[icon];
            return (
              <li key={key} className="flex flex-col gap-2 border-t border-dust pt-4">
                <Icon size={20} className="text-sage" aria-hidden="true" />
                <span className="font-display text-[20px] font-medium leading-tight">{t(`for.${key}Title`)}</span>
                <span className="text-[14.5px] leading-relaxed text-sage">{t(`for.${key}Text`)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Each part of the app, with a small picture of it ────────────── */}
      {DEMOS.map((key, i) => {
        const Demo = DEMO_COMPONENTS[key];
        return (
          <section key={key} aria-labelledby={`qh-${key}`} className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 border-t border-sand py-14 md:grid-cols-2 md:gap-16 md:py-20">
            <div className={`flex flex-col gap-3 ${i % 2 ? 'md:order-last' : ''}`}>
              <p className="font-mono text-[11px] uppercase tracking-wider text-stone">
                {String(i + 1).padStart(2, '0')} · {t(`show.${key}Eyebrow`)}
              </p>
              <h2 id={`qh-${key}`} className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px]">
                {t(`show.${key}Title`)}
              </h2>
              <p className="text-[15.5px] leading-relaxed text-sage">{t(`show.${key}Text`)}</p>
            </div>
            <div className={`w-full max-w-[460px] ${i % 2 ? 'md:justify-self-start' : 'md:justify-self-end'}`}>
              <Demo />
            </div>
          </section>
        );
      })}

      {/* ── Works with other tools ─────────────────────────────────────── */}
      <section aria-labelledby="qh-tools" className="border-t border-sand py-14 md:py-20">
        <SectionHead id="qh-tools" title={t('tools.title')} lead={t('tools.lead')} />
        <ul className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map((key) => (
            <li key={key} className="flex flex-col gap-1.5 rounded-xl border border-sand bg-surface p-5">
              <span className="font-display text-[18px] font-medium leading-tight">{t(`tools.${key}Name`)}</span>
              <span className="text-[14px] leading-relaxed text-sage">{t(`tools.${key}Text`)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[12px] text-stone">{t('tools.trademarks')}</p>
      </section>

      {/* ── Desktop version (coming) ─────────────────────────────────────── */}
      <section aria-labelledby="qh-desktop" className="border-t border-sand py-14 md:py-20">
        <div className="flex flex-col gap-6 rounded-2xl bg-cream p-7 md:flex-row md:items-center md:justify-between md:p-10">
          <div className="flex max-w-[560px] flex-col gap-2.5">
            <span className="flex items-center gap-2">
              <DesktopIcon size={20} className="text-sage" />
              <SoonBadge>{t('soon')}</SoonBadge>
            </span>
            <h2 id="qh-desktop" className="font-display text-[26px] font-medium leading-tight md:text-[30px]">
              {t('desktopTitle')}
            </h2>
            <p className="text-[15px] leading-relaxed text-sage">{t('desktopText')}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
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
        </div>
      </section>

      {/* ── The name ─────────────────────────────────────────────────────── */}
      <section aria-labelledby="qh-name" className="grid gap-6 border-t border-sand py-14 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-14 md:py-20">
        <h2 id="qh-name" className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px]">
          {t('nameTitle')}
        </h2>
        <p className="text-[16px] italic leading-relaxed text-sage">{t('name')}</p>
      </section>
    </PublicFrame>
  );
}

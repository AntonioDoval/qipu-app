'use client';

// The privacy page, in plain words (also what Google asks for before the app is published).
// Each section is a heading and a few paragraphs from the messages (privacy.<section>.p1, p2…).

import { useLocale, useTranslations } from 'next-intl';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { PublicFrame } from './PublicFrame';
import { OPERATOR, PRIVACY_UPDATED } from './operator';

const SECTIONS = ['who', 'keeps', 'drive', 'use', 'where', 'storage', 'control', 'changes', 'credits'] as const;
const GOOGLE_POLICY = 'https://developers.google.com/terms/api-services-user-data-policy';
const GOOGLE_PERMISSIONS = 'https://myaccount.google.com/connections';

const link = (href: string) =>
  function Link(chunks: React.ReactNode) {
    return (
      <a href={href} className="text-accent underline decoration-dust underline-offset-2 hover:decoration-accent">
        {chunks}
      </a>
    );
  };

export function PrivacyPage() {
  const t = useTranslations('privacy');
  // The paragraphs that differ when the library lives in the browser (lib/libraryMode.ts).
  const tBrowser = useTranslations('privacyBrowser');
  const locale = useLocale();
  const updated = new Date(`${PRIVACY_UPDATED}T12:00:00Z`).toLocaleDateString(locale, { dateStyle: 'long' });
  const rich = {
    email: OPERATOR.email,
    name: OPERATOR.name,
    mail: link(`mailto:${OPERATOR.email}`),
    policy: link(GOOGLE_POLICY),
    google: link(GOOGLE_PERMISSIONS),
    citeproc: link('https://github.com/Juris-M/citeproc-js'),
    csl: link('https://citationstyles.org/'),
    b: (chunks: React.ReactNode) => <strong className="font-semibold">{chunks}</strong>,
  };

  return (
    <PublicFrame>
      <article className="font-text flex max-w-[680px] flex-col gap-10 pb-16 pt-10 md:pt-16">
        <header className="flex flex-col gap-4">
          <h1 className="font-display text-[38px] font-medium leading-tight tracking-tight">{t('title')}</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-stone">{t('updated', { date: updated })}</p>
          <p className="text-[16px] leading-relaxed text-sage">{t.rich('intro', rich)}</p>
        </header>

        {SECTIONS.map((s) => (
          <section key={s} className="flex flex-col gap-3">
            <h2 className="font-display text-[21px] font-medium tracking-tight">{t(`${s}.title`)}</h2>
            {(['p1', 'p2', 'p3', 'p4', 'p5'] as const)
              .filter((p) => t.has(`${s}.${p}`))
              .map((p) => (
                <p key={p} className="text-[15px] leading-relaxed">
                  {BROWSER_LIBRARY && tBrowser.has(`${s}.${p}` as 'keeps.p2') ? tBrowser.rich(`${s}.${p}` as 'keeps.p2', rich) : t.rich(`${s}.${p}`, rich)}
                </p>
              ))}
          </section>
        ))}
      </article>
    </PublicFrame>
  );
}

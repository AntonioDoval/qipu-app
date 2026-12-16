// "Hecho en Argentina" with a small drawn flag (an emoji flag shows as "AR" on Windows).
// Always in Spanish, in every language (decided 2026-12-16), so it is marked lang="es".

import { useTranslations } from 'next-intl';
import { ARGENTINA_FLAG as F } from '@/lib/tokens';

function Flag() {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" focusable="false" className="shrink-0 rounded-[2px] ring-1 ring-dust">
      <rect width="18" height="4" fill={F.celeste} />
      <rect y="4" width="18" height="4" fill={F.white} />
      <rect y="8" width="18" height="4" fill={F.celeste} />
      <circle cx="9" cy="6" r="1.45" fill={F.sun} stroke={F.sunEdge} strokeWidth="0.35" />
    </svg>
  );
}

export function MadeInArgentina() {
  const t = useTranslations('public');
  return (
    <span lang="es" className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10.5px] uppercase tracking-wider text-sage">
      {t('madeIn')}
      <Flag />
    </span>
  );
}

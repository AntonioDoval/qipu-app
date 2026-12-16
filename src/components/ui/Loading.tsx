'use client';

// "Loading…" with a turning circle, for anything that waits on the network.

import { useTranslations } from 'next-intl';
import { Loader2 } from './icons';

export function Loading({ label, className = 'p-6' }: { label?: string; className?: string }) {
  const t = useTranslations('common');
  return (
    <p role="status" className={`flex items-center gap-2 text-[13px] text-sage ${className}`}>
      <Loader2 size={15} className="animate-spin" /> {label ?? t('loading')}
    </p>
  );
}

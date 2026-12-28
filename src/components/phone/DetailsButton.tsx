'use client';

// ⓘ on a phone, always the last button of the bar at the foot of an open item: brings up its details.
// An item with no bar of its own (a matrix, a canvas, a text still without its PDF) gets this one.

import { useTranslations } from 'next-intl';
import { useShell } from '@/components/shell/ShellProvider';
import { Info } from '@/components/ui/icons';

export function DetailsButton({ className, onOpen, size = 24 }: { className: string; onOpen?: () => void; size?: number }) {
  const t = useTranslations('phone');
  const { setPanel } = useShell();
  return (
    <button type="button" aria-label={t('details')} aria-haspopup="dialog" onClick={onOpen ?? (() => setPanel(true))} className={className}>
      <Info size={size} />
    </button>
  );
}

/** `children`: what goes before ⓘ. */
export function PhoneItemBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="qipu-bar-bottom shrink-0 border-t border-dust bg-surface">
      <div className="flex min-h-[64px] items-center gap-1 py-1 pl-5 pr-3">
        <div className="min-w-0 flex-1">{children}</div>
        <DetailsButton className="grid size-11 shrink-0 place-items-center rounded-lg active:bg-sand" />
      </div>
    </div>
  );
}

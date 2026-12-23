'use client';

// The tip shown the first time a PDF or a note is open. It dims nothing and takes no keyboard: the
// person can go on working, and it goes away when they do what it says or press Got it.

import { useTranslations } from 'next-intl';
import type { Tip } from '@/lib/onboarding';
import { Callout, Key, MainButton } from './Callout';
import { useOnboarding } from './OnboardingProvider';
import { useShell } from '@/components/shell/ShellProvider';

/** The note's tip goes under what is written; the reader's, under the colors. */
const TARGET: Record<Tip, string> = { reader: '[data-tour="colors"]', note: '.qipu-md .cm-line:last-child' };

export function FirstTip({ tip, hidden }: { tip: Tip; hidden?: boolean }) {
  const t = useTranslations('onboarding');
  const { tipShown, closeTip } = useOnboarding();
  const { narrow } = useShell();
  if (hidden || !tipShown(tip)) return null;
  return (
    <Callout target={narrow ? `[data-tour="${tip}-bar"]` : TARGET[tip]} sides={['bottom']} title={t(narrow && tip === 'reader' ? 'tips.reader.phoneTitle' : `tips.${tip}.title`)} footer={<MainButton onClick={() => closeTip(tip)}>{t('gotIt')}</MainButton>}>
      {t.rich(narrow ? `tips.${tip}.phone` : `tips.${tip}.text`, { k: (chunks) => <Key>{chunks}</Key> })}
    </Callout>
  );
}

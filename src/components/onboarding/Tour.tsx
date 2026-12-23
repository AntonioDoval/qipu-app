'use client';

// The cards over the screen: the welcome, the five stops of the tour on the real library, and where
// to add the first text (from the Getting started list).

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useLibraryBackup } from '@/components/backup/LibraryBackupProvider';
import type { Side } from '@/lib/callout';
import { TOUR_STOPS, type TourStop } from '@/lib/onboarding';
import { Callout, MainButton, QuietButton } from './Callout';
import { useShell } from '@/components/shell/ShellProvider';
import { useOnboarding } from './OnboardingProvider';

const SIDES: Record<TourStop, readonly Side[]> = {
  add: ['bottom', 'left'],
  search: ['bottom'],
  sidebar: ['right', 'bottom'],
  details: ['left', 'top'],
  settings: ['right', 'top'],
};

/** On a phone, the parts that are elsewhere: Browse in place of the sidebar, and a text's ⋯ in place of the panel. */
const ON_PHONE: Partial<Record<TourStop, string>> = { sidebar: '[data-tour="browse"]', details: 'li:first-child [data-tour="more"]' };

const bold = (chunks: React.ReactNode) => <b className="font-semibold">{chunks}</b>;

export function Tour() {
  const t = useTranslations('onboarding');
  const { onScreen, name, startTour, goToStop, endTour, closeFirstText } = useOnboarding();
  const { drive } = useLibraryBackup();
  const { narrow } = useShell();

  if (onScreen === null) return null;

  if (onScreen === 'welcome') {
    return (
      <Callout
        modal
        target={null}
        sides={[]}
        title={name ? t('welcomeName', { name }) : t('welcome')}
        onEscape={endTour}
        footer={
          <>
            <QuietButton onClick={endTour}>{t('notNow')}</QuietButton>
            <MainButton onClick={startTour}>{t('start')}</MainButton>
          </>
        }
      >
        {t('welcomeText')}
      </Callout>
    );
  }

  if (onScreen === 'firstText') return <FirstText onClose={closeFirstText} />;

  const stop = TOUR_STOPS[onScreen];
  const last = onScreen === TOUR_STOPS.length - 1;
  const next = () => (last ? endTour() : goToStop(onScreen + 1));
  const back = () => onScreen > 0 && goToStop(onScreen - 1);
  return (
    <Callout
      modal
      target={(narrow && ON_PHONE[stop]) || `[data-tour="${stop}"]`}
      sides={SIDES[stop]}
      title={t(`stops.${stop}.title`)}
      onEscape={endTour}
      onArrow={(step) => (step === 1 ? !last && next() : back())}
      footer={
        <>
          <Knots at={onScreen} label={t('stopOf', { n: onScreen + 1, total: TOUR_STOPS.length })} />
          <span className="flex-1" />
          {!last && <QuietButton onClick={endTour}>{t('skip')}</QuietButton>}
          {onScreen > 0 && <QuietButton onClick={back}>{t('back')}</QuietButton>}
          <MainButton onClick={next}>{t(last ? 'finish' : 'next')}</MainButton>
        </>
      }
    >
      {/* The line about Drive is there only when the library lives in this browser. */}
      {narrow ? t.rich(`stops.${stop}.phone`, { b: bold }) : stop === 'settings' && !drive ? t('stops.settings.textOnly') : t.rich(`stops.${stop}.text`, { b: bold })}
    </Callout>
  );
}

/** Points at the ways to add a text: the cards of an empty library, or + Add. They can be clicked right away. */
function FirstText({ onClose }: { onClose: () => void }) {
  const t = useTranslations('onboarding');
  const { narrow } = useShell();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-tour="add"], [data-tour-first]')) onClose();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [onClose]);
  return (
    <Callout
      modal
      // On a phone, + Add is in the bar at the foot.
      target={narrow ? '[data-tour="add"]' : "[data-tour-first], main:not(:has([data-tour-first])) [data-tour='add']"}
      sides={['bottom', 'top', 'left']}
      title={t('firstText.title')}
      onTarget={onClose}
      onEscape={onClose}
      footer={<MainButton onClick={onClose}>{t('gotIt')}</MainButton>}
    >
      {t(narrow ? 'firstText.phone' : 'firstText.text')}
    </Callout>
  );
}

/** Where the tour is: a cord with a knot per card, like a quipu. */
function Knots({ at, label }: { at: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="relative flex items-center gap-[9px]">
      <span className="absolute inset-x-0.5 top-1/2 h-px bg-stone" />
      {TOUR_STOPS.map((stop, i) => (
        <span key={stop} className={`relative size-[9px] rounded-full border ${i <= at ? 'border-accent bg-accent' : 'border-stone bg-surface'}`} />
      ))}
    </span>
  );
}

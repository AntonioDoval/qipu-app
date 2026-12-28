'use client';

// The Getting started list, in the sidebar above Trash: four steps that tick themselves as the
// person does them. A click on a step goes to where it is done. It goes away when all are done.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, X } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toaster';
import { STEPS, type Step } from '@/lib/onboarding';
import { useShell } from '@/components/shell/ShellProvider';
import { useOnboarding } from './OnboardingProvider';

export function GettingStarted() {
  const t = useTranslations('onboarding');
  const { toast } = useToast();
  const { narrow } = useShell();
  const { listShown, done, reviewing, hideList, goToStep } = useOnboarding();
  const [picked, setPicked] = useState<Step | null>(null);
  if (!listShown) return null;

  if (done.length === STEPS.length && !reviewing) {
    return (
      <section aria-labelledby="qipu-started" className="shrink-0 border-t border-dust px-4 pb-4 pt-3">
        <h2 id="qipu-started" className="flex items-center gap-2 font-display text-[15px] font-semibold">
          <Knot done />
          {t('allDone')}
        </h2>
        <p className="mb-3 mt-2 text-[13px] leading-snug text-ink/80">{t('allDoneText')}</p>
        <div className="flex flex-wrap gap-1">
          <a href="/guide" target="_blank" rel="noopener" className="font-ui rounded-md border border-dust bg-surface px-3 py-1 text-[13px] hover:border-stone">
            {t('openGuide')}
          </a>
          <button type="button" onClick={hideList} className="rounded-md px-2 py-1 text-[13px] text-sage hover:text-ink">
            {t('close')}
          </button>
        </div>
      </section>
    );
  }

  const current = STEPS.find((s) => !done.includes(s));
  // The step they clicked, until it is done.
  const explained = picked && (reviewing || !done.includes(picked)) ? picked : current;
  return (
    <section aria-labelledby="qipu-started" className="shrink-0 border-t border-dust py-2.5">
      <div className="flex items-center gap-2 pb-1 pl-4 pr-2.5">
        <h2 id="qipu-started" className="flex-1 font-display text-[15px] font-semibold">
          {t('listTitle')}
        </h2>
        <span aria-label={t('progress', { done: done.length, total: STEPS.length })} role="img" className="font-mono text-[11.5px] text-sage">
          {done.length}/{STEPS.length}
        </span>
        <button
          type="button"
          onClick={() => {
            hideList();
            toast(t('hidden'));
          }}
          aria-label={t('hide')}
          title={t('hide')}
          className="grid size-6 place-items-center rounded text-sage hover:bg-sand hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>
      <ol>
        {STEPS.map((step, i) => {
          const isDone = done.includes(step);
          return (
            <li key={step} className="relative">
              {i < STEPS.length - 1 && <span aria-hidden className={`absolute -bottom-2 left-6 top-6 w-px ${isDone ? 'bg-accent' : 'bg-stone'}`} />}
              <button
                type="button"
                onClick={() => {
                  setPicked(step);
                  goToStep(step);
                }}
                aria-current={step === current ? 'step' : undefined}
                className="font-body group relative flex w-full items-start gap-2.5 py-[5px] pl-4 pr-3 text-left hover:bg-sand"
              >
                <Knot done={isDone} current={step === current} />
                <span className="flex min-w-0 flex-col">
                  <span className={`text-[13px] leading-snug ${isDone ? 'text-sage line-through decoration-stone' : step === current ? 'font-semibold' : ''}`}>
                    {t(`steps.${step}.title`)}
                    {isDone && <span className="sr-only"> ({t('stepDone')})</span>}
                  </span>
                  {step === explained && <span className="text-[12px] leading-snug text-sage">{t(narrow ? `steps.${step}.phone` : `steps.${step}.hint`)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Knot({ done, current }: { done?: boolean; current?: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative grid size-[17px] shrink-0 place-items-center rounded-full ${
        done ? 'bg-accent text-paper' : current ? 'border-2 border-accent bg-surface' : 'border border-stone bg-cream'
      }`}
    >
      {done && <Check size={11} strokeWidth={3.4} />}
    </span>
  );
}

'use client';

// What double-clicking empty board space opens (spec §7D): a choice of free text, a text card or
// something from the library (a reference, source or note, or a highlight), found with a search.
// The new card goes where the double-click was.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Modal } from '@/components/ui/Modal';
import { ChevronLeft, FromLibraryIcon, TextCardIcon, Type } from '@/components/ui/icons';

export function NewCardDialog(props: {
  onFree: () => void;
  onText: () => void;
  /** The library list, for choosing an item or highlight. */
  picker: React.ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations('canvas');
  const [step, setStep] = useState<'choose' | 'item'>('choose');
  const choices = [
    { label: t('newFree'), hint: t('newFreeHint'), icon: <Type size={20} />, onClick: props.onFree },
    { label: t('newText'), hint: t('newTextHint'), icon: <TextCardIcon size={20} />, onClick: props.onText },
    { label: t('newItem'), hint: t('newItemHint'), icon: <FromLibraryIcon size={20} />, onClick: () => setStep('item') },
  ];
  return (
    <Modal title={step === 'choose' ? t('newCard') : t('newItem')} onClose={props.onClose} width={step === 'item' ? 'max-w-[520px]' : undefined}>
      {step === 'choose' ? (
        <div className="grid grid-cols-3 gap-2">
          {choices.map((c, i) => (
            <button
              key={c.label}
              type="button"
              autoFocus={i === 1}
              onClick={c.onClick}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-dust bg-surface px-2 py-3 text-center hover:border-accent hover:bg-softer focus-visible:border-accent focus-visible:outline-none"
            >
              <span className="text-accent">{c.icon}</span>
              <span className="text-[13.5px] font-medium text-ink">{c.label}</span>
              <span className="font-body text-[11.5px] leading-snug text-sage">{c.hint}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <button type="button" onClick={() => setStep('choose')} className="flex items-center gap-1 self-start text-[12.5px] text-sage hover:text-ink">
            <ChevronLeft size={14} /> {t('newBack')}
          </button>
          {props.picker}
        </>
      )}
    </Modal>
  );
}

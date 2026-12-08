'use client';

// Edit the five highlight colors and their names ("1 = Key argument", "3 = Disagree").

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import type { PaletteSlot } from '@/data';
import { Modal } from '@/components/ui/Modal';
import { DEFAULT_PALETTE } from './usePalette';

export function PaletteDialog(props: { palette: PaletteSlot[]; onSave: (p: PaletteSlot[]) => Promise<void>; onClose: () => void }) {
  const t = useTranslations('reader');
  const tCommon = useTranslations('common');
  const [slots, setSlots] = useState<PaletteSlot[]>(props.palette.map((p) => ({ ...p })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    try {
      await props.onSave(slots.map((s) => ({ color: s.color.toUpperCase(), name: s.name?.trim() || null })));
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('paletteTitle')}
      onClose={props.onClose}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={() => setSlots(DEFAULT_PALETTE.map((p, i) => ({ ...p, name: slots[i].name })))} className="mr-auto text-[12.5px] text-accent hover:underline">
            {t('paletteReset')}
          </button>
          <button type="button" onClick={props.onClose} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button type="button" disabled={busy} onClick={() => void save()} className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />} {tCommon('save')}
          </button>
        </>
      }
    >
      <p className="text-[12.5px] text-sage">{t('paletteIntro')}</p>
      {slots.map((s, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <kbd className="w-5 text-center font-mono text-[12px] text-sage">{i + 1}</kbd>
          <input
            type="color"
            value={s.color}
            onChange={(e) => setSlots(slots.map((x, k) => (k === i ? { ...x, color: e.target.value } : x)))}
            aria-label={t('colorN', { n: i + 1 })}
            className="h-8 w-10 cursor-pointer rounded border border-dust bg-surface p-0.5"
          />
          <input
            value={s.name ?? ''}
            onChange={(e) => setSlots(slots.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
            placeholder={t('colorNamePlaceholder')}
            maxLength={60}
            className="min-w-0 flex-1 rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[13.5px] outline-none placeholder:text-stone focus:border-accent2"
          />
        </div>
      ))}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}

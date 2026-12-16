'use client';

// "Annotations already in the PDFs" (spec §6): which Qipu color each color of the PDFs becomes, and
// whether they keep their own color on screen. Shown in the import dialog, after an upload that found
// some, and by "Import annotations from the PDF".

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ColorSlot, PaletteSlot } from '@/data';
import { PDF_COLOR_FAMILIES } from '@/lib/tokens';
import { COLOR_FAMILIES, familyCounts, type ColorFamily, type HighlightColorChoice } from '@/lib/pdfColors';
import type { FoundAnnotation } from '@/lib/pdf/pdfAnnotations';
import { Modal } from '@/components/ui/Modal';
import { Loader2 } from '@/components/ui/icons';

const SLOTS: ColorSlot[] = [1, 2, 3, 4, 5];

export function HighlightColorsChoice(props: {
  value: HighlightColorChoice;
  onChange: (next: HighlightColorChoice) => void;
  palette: PaletteSlot[];
  /** What was found: only these families are listed, with their counts and real colors. */
  found?: FoundAnnotation[];
}) {
  const t = useTranslations('pdfHighlights');
  const counts = useMemo(() => (props.found ? familyCounts(props.found) : null), [props.found]);
  const families = counts ? COLOR_FAMILIES.filter((f) => counts.has(f)) : COLOR_FAMILIES;
  const { value, onChange, palette } = props;
  const slotName = (s: ColorSlot) => palette[s - 1]?.name || t('slot', { n: s });
  const pick = (f: ColorFamily, slot: ColorSlot | 'closest') => onChange({ ...value, slots: { ...value.slots, [f]: slot } });

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label={t('modeLabel')} className="flex flex-col gap-1 text-[13px]">
        {(['adjust', 'keep'] as const).map((mode) => (
          <label key={mode} className="flex cursor-pointer items-start gap-2">
            <input type="radio" name="pdf-highlight-mode" checked={value.mode === mode} onChange={() => onChange({ ...value, mode })} className="mt-[3px]" />
            <span>
              {t(mode === 'adjust' ? 'modeAdjust' : 'modeKeep')}
              <span className="block text-[12px] text-sage">{t(mode === 'adjust' ? 'adjustNote' : 'keepNote')}</span>
            </span>
          </label>
        ))}
      </div>

      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="font-mono text-[10px] uppercase tracking-wider text-sage">
            <th className="pb-1 text-left font-normal">{t('original')}</th>
            <th className="pb-1 text-left font-normal">{t('inQipu')}</th>
          </tr>
        </thead>
        <tbody>
          {families.map((f) => {
            const c = counts?.get(f);
            return (
              <tr key={f} className="border-t border-sand">
                <td className="py-1.5 pr-3">
                  <span className="flex items-center gap-2">
                    <span aria-hidden className="h-3.5 w-5 shrink-0 rounded-sm border border-dust" style={{ background: c?.sample ?? PDF_COLOR_FAMILIES[f] }} />
                    <span>
                      {t(`family_${f}`)}
                      {c && <span className="text-sage"> · {c.count}</span>}
                    </span>
                  </span>
                </td>
                <td className="py-1.5">
                  <span role="radiogroup" aria-label={t('becomes', { color: t(`family_${f}`) })} className="flex flex-wrap items-center gap-1">
                    {SLOTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={value.slots[f] === s}
                        title={slotName(s)}
                        aria-label={slotName(s)}
                        onClick={() => pick(f, s)}
                        className="grid h-6 w-6 place-items-center rounded-md border border-transparent aria-checked:border-ink"
                      >
                        <span className="h-4 w-4 rounded-sm" style={{ background: palette[s - 1]?.color }} />
                      </button>
                    ))}
                    {f === 'other' && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={value.slots[f] === 'closest'}
                        onClick={() => pick(f, 'closest')}
                        className="rounded-md border border-transparent px-1.5 py-0.5 text-[12px] text-sage aria-checked:border-ink aria-checked:text-ink"
                      >
                        {t('closest')}
                      </button>
                    )}
                    <span className="ml-1 text-[11.5px] text-sage">
                      {value.slots[f] === 'closest' ? '' : slotName(value.slots[f] as ColorSlot)}
                    </span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The same choice in a dialog, for annotations found in one or more PDFs (or to be found in them). */
export function HighlightColorsDialog(props: {
  initial: HighlightColorChoice;
  palette: PaletteSlot[];
  found?: FoundAnnotation[];
  /** How many PDFs will be read (when the annotations aren't known yet). */
  pdfCount?: number;
  onClose: () => void;
  onConfirm: (choice: HighlightColorChoice) => void | Promise<void>;
}) {
  const t = useTranslations('pdfHighlights');
  const tCommon = useTranslations('common');
  const [choice, setChoice] = useState(props.initial);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await props.onConfirm(choice);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={t('title')}
      onClose={props.onClose}
      busy={busy}
      width="max-w-md"
      footer={
        <>
          <button type="button" onClick={props.onClose} className="rounded-md px-3 py-1.5 text-[13px] text-sage hover:text-ink">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {props.found ? t('importCount', { count: props.found.length }) : t('importFrom', { count: props.pdfCount ?? 1 })}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-sage">{t('intro')}</p>
        <HighlightColorsChoice value={choice} onChange={setChoice} palette={props.palette} found={props.found} />
      </div>
    </Modal>
  );
}

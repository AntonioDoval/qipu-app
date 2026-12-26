'use client';

// "+ Add → Source → Paste text": the source's details (the same form as every upload) and its text.
// Since 2026-12-17 the text becomes a PDF (made in the browser), stored in the Qipu folder and read
// like any uploaded PDF, so it opens in the PDF reader and can be highlighted and annotated.
// (Texts pasted before then stay as they were, in the text reader.)

import { useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { addPastedText, type PasteStage } from '@/lib/pdf/pastedSource';
import { useTypeLabel } from '@/components/library/labels';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from '@/components/library/LibraryProvider';
import { DetailsScreen } from '@/components/details/DetailsScreen';
import { DetailsForm } from '@/components/details/DetailsForm';
import { draftToInput, type DetailsDraft } from '@/components/details/detailsDraft';
import { useSourceTypes } from '@/components/details/useDetails';
import { itemHref } from '@/lib/itemHref';

const EMPTY: DetailsDraft = { kind: 'source', type: 'document', title: '', authors: [], date: '', fields: {}, meta: {} };

export function PasteTextDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('paste');
  const tCommon = useTranslations('common');
  const tStorage = useTranslations('storage');
  const tUpload = useTranslations('upload');
  const tDetails = useTranslations('details');
  const typeLabel = useTypeLabel();
  const { toast } = useToast();
  const lib = useLibrary();
  const nav = useNavigation();
  const [draft, setDraft] = useState<DetailsDraft>(EMPTY);
  const [text, setText] = useState('');
  const [stage, setStage] = useState<PasteStage | null>(null);
  const busy = stage !== null;
  const [error, setError] = useState<string | null>(null);
  const [sourceTypes, addSourceType] = useSourceTypes();
  const ready = !!draft.title.trim() && !!text.trim();

  const save = async () => {
    setStage('making');
    setError(null);
    try {
      const input = draftToInput(draft, { csl: {} });
      const { item, renameFailed } = await addPastedText(text.replace(/\r\n?/g, '\n').trim(), input, {
        typeLabel: typeLabel({ type: input.type }),
        textFolderName: tStorage('textFolder'),
        onStage: setStage,
      });
      lib.upsertItem(item);
      if (renameFailed) toast(tDetails('renameFailed'));
      onClose();
      nav.go(itemHref(item.id), item.title);
    } catch (e) {
      const why = e instanceof DriveNotConnectedError ? tUpload('driveNotConnected') : e instanceof Error ? e.message : String(e);
      setError(t('failed', { error: why }));
      setStage(null);
    }
  };

  return (
    <DetailsScreen
      title={t('title')}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !ready}
            title={ready ? undefined : t('needed')}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />} {stage ? t(stage) : t('save')}
          </button>
        </>
      }
    >
      <DetailsForm draft={draft} onChange={setDraft} sourceTypes={sourceTypes} onAddSourceType={addSourceType} fixedKind />
      <label className="flex flex-col gap-1">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('text')}</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('placeholder')}
          rows={12}
          className="min-h-[200px] w-full resize-y rounded-md border border-dust bg-surface px-3 py-2 font-body text-[14px] leading-relaxed outline-none placeholder:text-stone focus:border-accent2"
        />
        <span className="text-[12px] text-stone">{t('asPdf')}</span>
      </label>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </DetailsScreen>
  );
}

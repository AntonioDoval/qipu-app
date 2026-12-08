'use client';

// "+ Add → Source → Paste text": the source's details (the same form as every upload) and its text.
// The text is kept as it was pasted, read-only, and opens in the text reader. Its Markdown copy goes
// to the Qipu folder like every pasted text.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { getData } from '@/data';
import { Modal } from '@/components/ui/Modal';
import { useLibrary } from '@/components/library/LibraryProvider';
import { DetailsForm } from '@/components/details/DetailsForm';
import { draftToInput, type DetailsDraft } from '@/components/details/detailsDraft';
import { useSourceTypes } from '@/components/details/useDetails';

const EMPTY: DetailsDraft = { kind: 'source', type: 'document', title: '', authors: [], date: '', fields: {}, meta: {} };

export function PasteTextDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('paste');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const router = useRouter();
  const [draft, setDraft] = useState<DetailsDraft>(EMPTY);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceTypes, addSourceType] = useSourceTypes();
  const ready = !!draft.title.trim() && !!text.trim();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const input = draftToInput(draft, { csl: {} });
      const metadata = Object.fromEntries(Object.entries(input.metadata).filter(([, v]) => v !== undefined));
      const item = await getData().createItem({
        kind: 'source',
        type: input.type,
        title: input.title,
        csl: input.csl,
        metadata,
        contentSource: 'pasted',
        body: text.replace(/\r\n?/g, '\n').trim() + '\n',
      });
      lib.upsertItem(item);
      onClose();
      router.push(`/item/${item.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('title')}
      onClose={onClose}
      busy={busy}
      width="max-w-[680px]"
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
            {busy && <Loader2 size={14} className="animate-spin" />} {t('save')}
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
        <span className="text-[12px] text-stone">{t('readOnly')}</span>
      </label>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}

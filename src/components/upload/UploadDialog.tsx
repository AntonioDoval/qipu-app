'use client';

// The upload dialog (spec §4): first "Bibliography or Sources?", then the file list on the left
// and the details form of the selected file on the right. Every file is checked and saved on its own.

import { useTranslations } from 'next-intl';
import { BookOpen, Check, Loader2, NotebookPen } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { DetailsForm } from '@/components/details/DetailsForm';
import { missing } from '@/components/details/detailsDraft';
import { previewFileName, useSourceTypes } from '@/components/details/useDetails';
import { DuplicateLine, ResultLine, type DuplicateActions, type Upload, type UploadKind } from './UploadProvider';

export function UploadDialog(props: {
  fileCount: number;
  kind: UploadKind | null;
  entries: Upload[];
  selected: string | null;
  onChooseKind: (kind: UploadKind) => void;
  onSelect: (key: string) => void;
  onDraftChange: (key: string, draft: NonNullable<Upload['draft']>) => void;
  onLookup: (key: string) => void;
  onSave: (key: string) => void;
  onClose: () => void;
  duplicateActions: DuplicateActions;
}) {
  const t = useTranslations('upload');
  const tCommon = useTranslations('common');
  const [sourceTypes, addSourceType] = useSourceTypes();
  const entry = props.entries.find((u) => u.key === props.selected) ?? props.entries[0];
  const unsaved = props.entries.filter((u) => !u.saved && u.key !== entry?.key).length;
  const ready = !!entry?.item && !!entry.draft && entry.status === 'done';

  // Step 1: what are these files?
  if (!props.kind) {
    return (
      <Modal title={t('reviewTitle', { count: props.fileCount })} onClose={props.onClose} width="max-w-[540px]">
        <p className="font-display text-[17px]">{t('whatAreThey')}</p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <KindChoice icon={<BookOpen size={20} strokeWidth={1.6} className="text-kind-bibliography" />} label={t('chooseBibliography')} hint={t('chooseBibliographyHint')} onClick={() => props.onChooseKind('bibliography')} />
          <KindChoice icon={<NotebookPen size={20} strokeWidth={1.6} className="text-kind-source" />} label={t('chooseSource')} hint={t('chooseSourceHint')} onClick={() => props.onChooseKind('source')} />
        </div>
        <p className="text-[12.5px] text-sage">{t('whatHint')}</p>
      </Modal>
    );
  }

  return (
    <Modal
      title={t('reviewTitle', { count: props.entries.length })}
      onClose={props.onClose}
      width="max-w-[960px]"
      bare
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <p className="mr-auto max-w-[460px] text-[12px] text-stone">{t('unsavedNote')}</p>
          <button type="button" onClick={props.onClose} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('close')}
          </button>
          {entry && entry.status !== 'duplicate' && entry.status !== 'restored' && (
            <button
              type="button"
              onClick={() => props.onSave(entry.key)}
              disabled={!ready || entry.saving || !entry.draft?.title.trim()}
              title={ready ? undefined : t('waitForFile')}
              className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
            >
              {entry.saving && <Loader2 size={14} className="animate-spin" />}
              {unsaved > 0 ? t('saveNext') : t('saveLast')}
            </button>
          )}
        </div>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[250px_1fr] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
        {/* File list */}
        <ul className="flex max-h-[30vh] flex-col overflow-y-auto border-b border-dust md:max-h-none md:min-h-0 md:border-b-0 md:border-r">
          {props.entries.map((u) => (
            <li key={u.key}>
              <button
                type="button"
                onClick={() => props.onSelect(u.key)}
                aria-current={u.key === entry?.key}
                className="flex w-full flex-col gap-0.5 border-b border-sand px-4 py-2.5 text-left hover:bg-softer aria-[current=true]:bg-soft"
              >
                <span className="flex items-center gap-1.5 text-[13px] font-medium">
                  {u.saved && <Check size={13} className="shrink-0 text-kind-source" />}
                  <span className="line-clamp-2">{u.draft?.title || u.name}</span>
                </span>
                {u.status === 'duplicate' || u.status === 'restored' ? <DuplicateNote u={u} /> : <StatusLine u={u} />}
              </button>
            </li>
          ))}
        </ul>

        {/* Form of the selected file */}
        <div className="px-5 py-4 md:min-h-0 md:overflow-y-auto">
          {entry?.draft ? (
            <>
              <DetailsForm
                key={entry.key}
                draft={entry.draft}
                onChange={(d) => props.onDraftChange(entry.key, d)}
                sourceTypes={sourceTypes}
                onAddSourceType={addSourceType}
                candidates={entry.candidates}
                lookup={entry.lookup}
                onLookup={entry.status === 'done' ? () => props.onLookup(entry.key) : undefined}
                fileName={entry.item ? previewFileName(entry.item, entry.draft) : null}
              />
              {entry.saveError && (
                <p role="alert" className="mt-3 text-[13px] text-danger">
                  {entry.saveError}
                </p>
              )}
            </>
          ) : entry && (entry.status === 'duplicate' || entry.status === 'restored') ? (
            <div className="text-[13.5px]">
              <DuplicateLine u={entry} actions={props.duplicateActions} />
            </div>
          ) : (
            <p className="flex items-center gap-2 text-[13.5px] text-sage">
              {entry && (entry.status === 'waiting' || entry.status === 'uploading') && <Loader2 size={15} className="animate-spin" />}
              {entry ? <StatusLine u={entry} /> : null}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

function KindChoice(props: { icon: React.ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="flex flex-col items-start gap-1.5 rounded-lg border border-dust bg-surface p-3.5 text-left hover:border-accent2 hover:bg-softer"
    >
      {props.icon}
      <span className="text-[15px] font-medium">{props.label}</span>
      <span className="text-[12.5px] text-sage">{props.hint}</span>
    </button>
  );
}

/** In the file list: a short word; the actions are on the right. */
function DuplicateNote({ u }: { u: Upload }) {
  const t = useTranslations('upload');
  return u.status === 'restored' ? (
    <span className="text-[12px] text-kind-source">{t('restoredShort')}</span>
  ) : (
    <span className="text-[12px] text-accent2">{t(u.duplicateOf?.inTrash ? 'duplicateInTrashShort' : 'duplicateShort')}</span>
  );
}

function StatusLine({ u }: { u: Upload }) {
  const t = useTranslations('upload');
  const cls = 'text-[12px] text-stone';
  if (u.status === 'waiting') return <span className={cls}>{t('waiting')}</span>;
  if (u.status === 'uploading') return <span className={cls}>{t('statusUploading', { percent: Math.round(u.progress * 100) })}</span>;
  if (u.status === 'processing') return <span className={cls}>{t('statusReading')}</span>;
  if (u.status === 'error') return <span className="text-[12px] text-danger">{u.error}</span>;
  if (u.status === 'drive') return <span className="text-[12px] text-danger">{t('driveNotConnected')}</span>;
  if (u.status === 'notPdf') return <span className="text-[12px] text-danger">{t('notPdf')}</span>;
  if (u.saved) return <span className="text-[12px] text-kind-source">{t('statusSaved')}</span>;
  if (u.lookup === 'searching') return <span className={cls}>{t('statusLooking')}</span>;
  if (u.result && 'failed' in u.result) return <ResultLine result={u.result} />;
  const gaps = u.draft ? missing(u.draft) : [];
  if (gaps.length) return <span className="text-[12px] text-accent2">{t('statusMissing', { fields: gaps.map((g) => t(`missing_${g}`)).join(', ') })}</span>;
  return <span className={cls}>{t('statusReady')}</span>;
}

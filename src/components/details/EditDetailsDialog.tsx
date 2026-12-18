'use client';

// "Edit details" (from the ⋯ menu of a library row): the same form as at upload.
// Saving also updates the citekey and renames the file(s) in Drive to match.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { getData, saveItemDetails, type Item } from '@/data';
import { lookupDetails, type Candidate } from '@/lib/lookup';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { DetailsScreen } from './DetailsScreen';
import { DetailsForm, type LookupState } from './DetailsForm';
import { draftFromItem, draftToInput } from './detailsDraft';
import { cluesFor, previewFileName, useSourceTypes } from './useDetails';

export function EditDetailsDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const t = useTranslations('details');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const { toast } = useToast();
  const [draft, setDraft] = useState(() => draftFromItem(item));
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [lookup, setLookup] = useState<LookupState>('idle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceTypes, addSourceType] = useSourceTypes();

  const runLookup = async () => {
    setLookup('searching');
    const found = await lookupDetails(cluesFor(item, draft));
    setCandidates(found);
    setLookup('done');
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { item: saved, renameFailed } = await saveItemDetails(getData(), item, draftToInput(draft, item));
      lib.upsertItem(saved);
      if (renameFailed) toast(t('renameFailed'));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <DetailsScreen
      title={t('editTitle')}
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
            disabled={busy || !draft.title.trim()}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />} {tCommon('save')}
          </button>
        </>
      }
    >
      <DetailsForm
        draft={draft}
        onChange={setDraft}
        sourceTypes={sourceTypes}
        onAddSourceType={addSourceType}
        candidates={candidates}
        lookup={lookup}
        onLookup={() => void runLookup()}
        fileName={previewFileName(item, draft)}
        selfId={item.id}
      />
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </DetailsScreen>
  );
}

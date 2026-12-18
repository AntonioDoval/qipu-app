'use client';

// One reference of an import, opened from the review (click its title): the same details screen as
// everywhere else, filled in from the BibTeX or Paperpile export. Nothing is saved to the library here:
// the details are used when the import runs. References not opened are imported as they are.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DetailsForm, type LookupState } from '@/components/details/DetailsForm';
import { DetailsScreen } from '@/components/details/DetailsScreen';
import { cluesFromDraft, draftFromItem, draftToInput, type DetailsDraft } from '@/components/details/detailsDraft';
import { useSourceTypes } from '@/components/details/useDetails';
import type { Item } from '@/data';
import type { BibEntry } from '@/lib/import/bibtex';
import { lookupDetails, type Candidate } from '@/lib/lookup';

export function entryDraft(entry: BibEntry): DetailsDraft {
  return draftFromItem({ kind: 'bibliography', type: entry.type, title: entry.title, csl: entry.csl, metadata: {} } as unknown as Item);
}

export function ImportEntryDialog({ entry, onUse, onClose }: { entry: BibEntry; onUse: (entry: BibEntry) => void; onClose: () => void }) {
  const t = useTranslations('import');
  const tCommon = useTranslations('common');
  const [draft, setDraft] = useState(() => entryDraft(entry));
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [lookup, setLookup] = useState<LookupState>('idle');
  const [sourceTypes, addSourceType] = useSourceTypes();

  const searchAgain = async () => {
    setLookup('searching');
    setCandidates((await lookupDetails(cluesFromDraft(draft))).filter((c) => c.source !== 'pdf'));
    setLookup('done');
  };

  const use = () => {
    const input = draftToInput(draft, { csl: entry.csl });
    onUse({ ...entry, type: input.type, title: input.title, csl: input.csl });
    onClose();
  };

  return (
    <DetailsScreen
      title={t('detailsTitle')}
      onClose={onClose}
      layer="z-[95]"
      notice={t('detailsNote')}
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={use}
            disabled={!draft.title.trim()}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {t('useDetails')}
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
        onLookup={() => void searchAgain()}
        fixedKind
      />
    </DetailsScreen>
  );
}

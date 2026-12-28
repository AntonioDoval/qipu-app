'use client';

// The note's formatting bar on a phone: at the foot of the screen, just above the keyboard, with
// what is used most, and ⓘ for the note's details. A photo taken here is saved in the library and shown
// in the note.

import { undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { useTranslations } from 'next-intl';
import { AtSign, Bold, CameraIcon, Hash, Heading1, Link2, List, UndoIcon } from '@/components/ui/icons';
import { DetailsButton } from '@/components/phone/DetailsButton';
import { useTakePhoto } from '@/components/phone/useTakePhoto';
import { cycleHeading, startCite, startLink, startTag, toggleLines, toggleWrap } from './editor/commands';

export function PhoneNoteBar({ run, onPhoto }: { run: (command: (v: EditorView) => boolean) => void; onPhoto: (file: File) => void }) {
  const t = useTranslations('note');
  const tPhone = useTranslations('phone');
  const tCommon = useTranslations('common');
  const { input, take } = useTakePhoto(onPhoto);
  const buttons: { label: string; icon: typeof Bold; act: () => void }[] = [
    { label: tPhone('heading'), icon: Heading1, act: () => run(cycleHeading) },
    { label: t('bold'), icon: Bold, act: () => run((v) => toggleWrap(v, '**')) },
    { label: t('bulletList'), icon: List, act: () => run((v) => toggleLines(v, 'bullet')) },
    { label: t('cite'), icon: AtSign, act: () => run(startCite) },
    { label: t('tag'), icon: Hash, act: () => run(startTag) },
    { label: t('link'), icon: Link2, act: () => run(startLink) },
    { label: tPhone('ways.photo'), icon: CameraIcon, act: take },
    { label: tCommon('undo'), icon: UndoIcon, act: () => run(undo) },
  ];
  const place = 'grid h-11 min-w-0 flex-1 place-items-center rounded-lg active:bg-sand';
  return (
    <div role="toolbar" aria-label={t('formatting')} data-tour="note-bar" className="qipu-bar-bottom shrink-0 border-t border-dust bg-surface">
      <div className="flex justify-between px-1.5 py-1">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="button"
            aria-label={b.label}
            // Keeps the cursor in the text and the keyboard up.
            onMouseDown={(e) => e.preventDefault()}
            onClick={b.act}
            className={place}
          >
            <b.icon size={21} />
          </button>
        ))}
        <DetailsButton size={21} className={place} />
      </div>
      {input}
    </div>
  );
}

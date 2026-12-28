'use client';

// + Add on a phone: a text note, a photo taken now, a file, a pasted text, or a reference.
// What needs a big screen (importing a library, matrices, canvases) is left to the computer.

import { useTranslations } from 'next-intl';
import { useNewEmptyNote } from '@/components/note/useNewNote';
import { BibliographyIcon, CameraIcon, ClipboardPaste, Hash, KIND_COLORS, NoteIcon, PdfIcon, type QipuIcon } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/Sheet';
import { useUploads } from '@/components/upload/UploadProvider';
import type { ItemKind } from '@/data';
import { useTakePhoto } from './useTakePhoto';

export function AddSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations('phone');
  const tKinds = useTranslations('kinds');
  const tLib = useTranslations('library');
  const uploads = useUploads();
  const newNote = useNewEmptyNote(tLib('untitledNote'));
  const photo = useTakePhoto((file) => {
    onClose();
    void uploads.upload([file], 'source');
  });
  const then = (act: () => void) => () => {
    onClose();
    act();
  };

  const groups: { kind: ItemKind; ways: { icon: QipuIcon; name: 'note' | 'photo' | 'file' | 'paste' | 'pdf' | 'reference'; act: () => void }[] }[] = [
    { kind: 'note', ways: [{ icon: NoteIcon, name: 'note', act: then(newNote) }] },
    {
      kind: 'source',
      ways: [
        { icon: CameraIcon, name: 'photo', act: photo.take },
        { icon: PdfIcon, name: 'file', act: then(() => uploads.addFiles('source')) },
        { icon: ClipboardPaste, name: 'paste', act: then(() => void uploads.pasteText()) },
      ],
    },
    {
      kind: 'bibliography',
      ways: [
        { icon: BibliographyIcon, name: 'pdf', act: then(() => uploads.addFiles('bibliography')) },
        { icon: Hash, name: 'reference', act: then(uploads.addReference) },
      ],
    },
  ];

  return (
    <Sheet title={t('add')} onClose={onClose}>
      {photo.input}
      {groups.map(({ kind, ways }) => (
        <section key={kind} className="mt-2">
          <h3 className="text-[14px] font-semibold text-sage">{tKinds(kind)}</h3>
          {ways.map(({ icon: Icon, name, act }) => (
            <button key={name} type="button" onClick={act} className="flex w-full items-center gap-3.5 rounded-lg py-2 text-left active:bg-softer">
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl bg-softer ${KIND_COLORS[kind]}`}>
                <Icon size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] leading-snug">{t(`ways.${name}`)}</span>
                <span className="font-body block text-[13.5px] leading-snug text-sage">{t(`ways.${name}Hint`)}</span>
              </span>
            </button>
          ))}
        </section>
      ))}
      <p className="mt-3 border-t border-sand pt-3 text-[13.5px] leading-snug text-sage">{t('onComputer')}</p>
    </Sheet>
  );
}

'use client';

// A note's properties under its title, like Obsidian's: the same fields as the header of its
// Markdown file in Drive (qipu-id, created, updated, projects), shown so the file holds no
// surprises. Collapsible; the choice is remembered in this browser.

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { CalendarClock, ChevronDown, Fingerprint, FolderClosed } from 'lucide-react';
import type { Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { fullDate } from '@/lib/format';
import { noteProperties } from '@/lib/markdownCopies';
import { useStored } from '@/lib/useStored';

export function NoteProperties({ note }: { note: Item }) {
  const t = useTranslations('note');
  const locale = useLocale();
  const lib = useLibrary();
  const ui = useLibraryUI();
  const router = useRouter();
  const [shown, setShown] = useStored('qipu.note.properties', false);

  const projects = lib.projects.filter((p) => lib.facts.projectIdsByItem.get(note.id)?.has(p.id));
  const props = noteProperties(note, projects.map((p) => p.name));

  const row = (icon: React.ReactNode, key: string, value: React.ReactNode) => (
    <div className="flex min-h-[28px] items-center gap-2 border-t border-sand py-1 first:border-t-0">
      <span className="flex w-[110px] shrink-0 items-center gap-1.5 font-mono text-[11.5px] text-sage">
        {icon} {key}
      </span>
      <span className="min-w-0 flex-1 text-[13px]">{value}</span>
    </div>
  );

  return (
    <section aria-label={t('properties')} className="flex flex-col">
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-expanded={shown}
        className="-ml-[18px] flex items-center gap-1 self-start rounded px-0.5 py-0.5 text-[12.5px] text-stone hover:text-ink"
      >
        <ChevronDown size={13} strokeWidth={2} className={`transition-transform ${shown ? '' : '-rotate-90'}`} />
        {t('properties')}
      </button>
      {shown && (
        <div className="mt-1 flex flex-col rounded-md">
          {row(
            <Fingerprint size={12} strokeWidth={1.8} />,
            'qipu-id',
            <span className="select-all break-all font-mono text-[11.5px] text-sage" title={t('qipuIdHint')}>
              {props['qipu-id']}
            </span>,
          )}
          {row(<CalendarClock size={12} strokeWidth={1.8} />, 'created', fullDate(props.created, locale))}
          {row(<CalendarClock size={12} strokeWidth={1.8} />, 'updated', fullDate(props.updated, locale))}
          {props.projects &&
            row(
              <FolderClosed size={12} strokeWidth={1.8} />,
              'projects',
              <span className="flex flex-wrap gap-1">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      ui.setProject(p.id);
                      router.push('/library');
                    }}
                    className="rounded-full bg-soft px-2 py-px text-[12px] text-accent hover:bg-softer"
                  >
                    {p.name}
                  </button>
                ))}
              </span>,
            )}
        </div>
      )}
    </section>
  );
}

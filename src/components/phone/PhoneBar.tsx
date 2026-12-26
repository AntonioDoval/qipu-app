'use client';

// The bar at the foot of the library on a phone: Library · + Add · Browse (projects, tags, trash), as icons.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useShell } from '@/components/shell/ShellProvider';
import { LibraryIcon, Plus, ProjectIcon } from '@/components/ui/icons';
import { AddSheet } from './AddSheet';

export function PhoneBar() {
  const t = useTranslations('phone');
  const { sidebarOpen, setSidebar } = useShell();
  const ui = useLibraryUI();
  const [adding, setAdding] = useState(false);
  const tab = 'grid h-14 flex-1 place-items-center rounded-lg text-sage aria-[current]:text-accent';
  return (
    <nav aria-label="Qipu" className="shrink-0 border-t border-dust bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center gap-2 px-4 py-1">
        <button
          type="button"
          aria-label={t('library')}
          className={tab}
          aria-current={!sidebarOpen || undefined}
          // Already in the library: back to all of it, as clicking "Qipu" on a computer.
          onClick={() => (sidebarOpen ? setSidebar(false) : ui.resetAll())}
        >
          <LibraryIcon size={26} />
        </button>
        <button
          type="button"
          data-tour="add"
          aria-haspopup="dialog"
          onClick={() => setAdding(true)}
          aria-label={t('add')}
          className="grid h-11 w-[72px] place-items-center rounded-xl bg-accent text-paper active:opacity-90"
        >
          <Plus size={25} />
        </button>
        <button type="button" data-tour="browse" aria-label={t('browse')} className={tab} aria-current={sidebarOpen || undefined} onClick={() => setSidebar(true)}>
          <ProjectIcon size={26} />
        </button>
      </div>
      {adding && <AddSheet onClose={() => setAdding(false)} />}
    </nav>
  );
}

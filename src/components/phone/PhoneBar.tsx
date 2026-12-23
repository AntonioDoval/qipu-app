'use client';

// The bar at the foot of the library on a phone: Library · + Add · Browse (projects, tags, trash).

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
  const tab = 'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[12px] text-sage aria-[current]:font-semibold aria-[current]:text-accent';
  return (
    <nav aria-label="Qipu" className="shrink-0 border-t border-dust bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center gap-2 px-4 py-1">
        <button
          type="button"
          className={tab}
          aria-current={!sidebarOpen || undefined}
          // Already in the library: back to all of it, as clicking "Qipu" on a computer.
          onClick={() => (sidebarOpen ? setSidebar(false) : ui.resetAll())}
        >
          <LibraryIcon size={23} />
          {t('library')}
        </button>
        <button
          type="button"
          data-tour="add"
          aria-haspopup="dialog"
          onClick={() => setAdding(true)}
          className="flex h-11 items-center gap-2 rounded-xl bg-accent pl-4 pr-6 text-[15px] text-paper active:opacity-90"
        >
          <Plus size={22} />
          {t('add')}
        </button>
        <button type="button" data-tour="browse" className={tab} aria-current={sidebarOpen || undefined} onClick={() => setSidebar(true)}>
          <ProjectIcon size={23} />
          {t('browse')}
        </button>
      </div>
      {adding && <AddSheet onClose={() => setAdding(false)} />}
    </nav>
  );
}

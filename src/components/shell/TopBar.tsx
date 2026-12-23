'use client';

// [◧] Qipu   ([← Back] [▤ Article] Malinowski, 1922: “Argonauts of…”)          [◨]
// The two toggles stay in the same place whether the panels are open or closed. ← Back returns
// to the item opened before this one; on the first item it reads ← Library.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, PanelLeft, PanelRight } from '@/components/ui/icons';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { fullLabel, shortLabel } from '@/lib/format';
import { useShortcutLabels } from '@/lib/shortcuts';
import { useLibraryBackup } from '@/components/backup/LibraryBackupProvider';
import { useShell } from './ShellProvider';
import { useTrail } from './useTrail';
import { KindIcon } from './KindIcon';
import { useTypeLabel } from '@/components/library/labels';

export function TopBar() {
  const t = useTranslations('shell');
  const { sidebarOpen, panelOpen, toggleSidebar, togglePanel } = useShell();
  const { itemById, status } = useLibrary();
  const keys = useShortcutLabels();
  const typeLabel = useTypeLabel();
  const { resetAll } = useLibraryUI();
  // The warning that work isn't reaching Drive is in the sidebar: a red dot says so while it is hidden.
  const { drive } = useLibraryBackup();
  const tDrive = useTranslations('driveState');
  const hiddenWarning = !sidebarOpen && !!drive?.problem;
  const pathname = usePathname();
  const openId = pathname.startsWith('/item/') ? pathname.split('/')[2] : null;
  const openItem = openId ? itemById(openId) : undefined;
  // While the library loads, every step counts; once loaded, items gone to the trash are skipped.
  const trail = useTrail(openId, (id) => status !== 'ready' || !!itemById(id));
  const previous = trail.previous ? itemById(trail.previous) : undefined;
  const button =
    'flex shrink-0 items-center gap-1.5 rounded-md border border-dust bg-surface px-2.5 py-1 text-[13px] font-medium text-ink shadow-sm hover:border-stone hover:bg-paper';

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-dust bg-cream px-3 md:px-4">
      <ToggleButton label={t('toggleSidebar', { keys: keys.toggleSidebar }) + (hiddenWarning ? ` · ${tDrive('hidden')}` : '')} pressed={sidebarOpen} onClick={toggleSidebar}>
        <PanelLeft size={18} />
        {hiddenWarning && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-danger" />}
      </ToggleButton>

      {/* prefetch: the library page is fetched in the background, so going back to it is instant. */}
      <Link
        href="/library"
        prefetch
        onClick={resetAll}
        title={t('home')}
        className="rounded px-1.5 font-display text-[21px] font-semibold tracking-tight text-ink hover:text-accent"
      >
        Qipu
      </Link>

      {openId && (
        <div className="ml-4 flex min-w-0 items-center gap-2 md:ml-6">
          {trail.previous ? (
            <button type="button" onClick={trail.back} title={previous ? t('backTo', { name: shortLabel(previous) }) : undefined} className={button}>
              <ArrowLeft size={15} />
              {t('back')}
            </button>
          ) : (
            <Link href="/library" prefetch className={button}>
              <ArrowLeft size={15} />
              {t('backToLibrary')}
            </Link>
          )}
          {openItem && (
            <>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-sand px-2.5 py-[3px] text-[12.5px] text-ink">
                <KindIcon kind={openItem.kind} type={openItem.type} size={14} />
                {typeLabel(openItem)}
              </span>
              <span className="truncate text-[13.5px] text-ink" title={fullLabel(openItem)}>
                {fullLabel(openItem)}
              </span>
            </>
          )}
        </div>
      )}

      <span className="flex-1" />

      <Working />

      <ToggleButton label={t('togglePanel', { keys: keys.togglePanel })} pressed={panelOpen} onClick={togglePanel}>
        <PanelRight size={18} />
      </ToggleButton>
    </header>
  );
}

/** "Updating…" while the library saves or reloads. Waits a moment, so quick work doesn't flicker. */
function Working() {
  const t = useTranslations('shell');
  const { busy } = useLibrary();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(busy), busy ? 250 : 0);
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <span role="status" aria-live="polite" className="mr-2 flex items-center gap-1.5 text-[12.5px] text-sage">
      {show && (
        <>
          <Loader2 size={14} className="animate-spin" />
          {t('working')}
        </>
      )}
    </span>
  );
}

function ToggleButton(props: { label: string; pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.pressed}
      aria-label={props.label}
      title={props.label}
      className="relative grid h-8 w-8 shrink-0 place-items-center rounded-md text-sage hover:bg-sand hover:text-ink aria-pressed:text-accent"
    >
      {props.children}
    </button>
  );
}

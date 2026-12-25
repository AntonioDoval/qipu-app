'use client';

// The top of the phone's screen. In the library: the name of the screen, whether the work is in
// Drive, and the person's picture (Settings). On an open item: ← back to where one came from, its
// short name with a second line written by the item (the page, whether a note is saved), and ⓘ,
// which brings up its details. It hides while one writes in a note with the keyboard up, to leave room
// for the text (.qipu-item-header in globals.css).

import { useRouter, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { DriveStateLine } from '@/components/backup/DriveStateLine';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { SettingsButton } from '@/components/shell/SettingsButton';
import { useShell } from '@/components/shell/ShellProvider';
import { useTrail } from '@/components/shell/useTrail';
import { ArrowLeft, Info } from '@/components/ui/icons';
import { phoneLabel } from '@/lib/format';
import { useSubtitle } from './subtitle';

const square = 'grid size-11 shrink-0 place-items-center rounded-lg text-ink disabled:opacity-40';

export function PhoneHeader() {
  const t = useTranslations('shell');
  const tPhone = useTranslations('phone');
  const { sidebarOpen, setPanel } = useShell();
  const { itemById, status } = useLibrary();
  const nav = useNavigation();
  const router = useRouter();
  const pathname = usePathname();
  const subtitle = useSubtitle();
  const openId = pathname.startsWith('/item/') ? pathname.split('/')[2] : null;
  const item = openId ? itemById(openId) : undefined;
  const trail = useTrail(openId, (id) => status !== 'ready' || !!itemById(id));
  const previous = trail.previous ? itemById(trail.previous) : undefined;

  if (!openId)
    return (
      <header className="qipu-safe-top shrink-0 bg-cream">
        <div className="flex h-14 items-center gap-2.5 px-5">
          <h1 className="flex-1 truncate font-display text-[27px] font-semibold tracking-tight">{sidebarOpen ? tPhone('browse') : 'Qipu'}</h1>
          <DriveStateLine only="state" />
          <SettingsButton compact />
        </div>
      </header>
    );

  return (
    <header className="qipu-safe-top shrink-0 border-b border-dust bg-cream">
      <div className="qipu-item-header flex h-[52px] items-center px-2">
        <button
          type="button"
          className={square}
          aria-label={previous ? t('backTo', { name: phoneLabel(previous) }) : t('backToLibrary')}
          onPointerEnter={() => router.prefetch('/library')}
          onClick={() => (trail.previous ? trail.back() : nav.go('/library'))}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <p className="truncate text-[16px]">{item ? phoneLabel(item) : ''}</p>
          {subtitle && (
            <p role="status" className="truncate text-[13px] text-sage">
              {subtitle}
            </p>
          )}
        </div>
        <button type="button" className={square} aria-label={tPhone('details')} disabled={!item} onClick={() => setPanel(true)}>
          <Info size={22} />
        </button>
      </div>
    </header>
  );
}

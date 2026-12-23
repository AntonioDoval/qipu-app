'use client';

// The frame around every screen: top bar, left sidebar, and the main area.
// On phone-width screens the sidebar floats over the content.

import { Sidebar } from './Sidebar';
import { useShell } from './ShellProvider';
import { TopBar } from './TopBar';
import { LEFT_PANEL, ResizeHandle, usePanelWidth } from './ResizeHandle';
import { useTranslations } from 'next-intl';
import { useNewNoteShortcut } from '@/components/note/useNewNote';
import { ResumeSignOut } from '@/components/backup/SignOutDialog';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { JumpBox } from './JumpBox';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarOpen, narrow, toggleSidebar } = useShell();
  const [width, setWidth] = usePanelWidth(LEFT_PANEL);
  const t = useTranslations('shell');
  const tLib = useTranslations('library');
  useNewNoteShortcut(tLib('untitledNote'));

  return (
    <div className="flex h-dvh flex-col bg-paper text-ink">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        {sidebarOpen && (
          <>
            {narrow && (
              <button
                type="button"
                aria-hidden
                tabIndex={-1}
                onClick={toggleSidebar}
                className="fixed inset-0 top-12 z-30 bg-scrim/20"
              />
            )}
            <aside
              className={narrow ? 'fixed bottom-0 left-0 top-12 z-40 w-72 border-r border-dust shadow-xl' : 'relative shrink-0 border-r border-dust'}
              style={narrow ? undefined : { width }}
            >
              <Sidebar />
              {!narrow && <ResizeHandle edge="right" width={width} onWidth={setWidth} initial={LEFT_PANEL.initial} label={t('resize')} />}
            </aside>
          </>
        )}
        <main className="min-h-0 min-w-0 flex-1">{children}</main>
      </div>
      <JumpBox />
      {BROWSER_LIBRARY && <ResumeSignOut />}
    </div>
  );
}

'use client';

// The frame around every screen: top bar, left sidebar, and the main area.
// On a phone it is the phone's own frame instead: a header, the screen, and in the library a bar at
// the foot (components/phone). There the sidebar is the Browse screen, over the library.

import { Sidebar } from './Sidebar';
import { useShell } from './ShellProvider';
import { TopBar } from './TopBar';
import { LEFT_PANEL, ResizeHandle, usePanelWidth } from './ResizeHandle';
import { useTranslations } from 'next-intl';
import { useNewNoteShortcut } from '@/components/note/useNewNote';
import { ResumeSignOut } from '@/components/backup/SignOutDialog';
import { PhoneBar } from '@/components/phone/PhoneBar';
import { PhoneHeader } from '@/components/phone/PhoneHeader';
import { useVisibleArea } from '@/components/phone/useVisibleArea';
import { ExtensionBridge } from '@/components/extension/ExtensionBridge';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { JumpBox } from './JumpBox';
import { useOpenItemId } from './useScreen';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarOpen, narrow } = useShell();
  const [width, setWidth] = usePanelWidth(LEFT_PANEL);
  const t = useTranslations('shell');
  const tLib = useTranslations('library');
  const inLibrary = !useOpenItemId();
  useNewNoteShortcut(tLib('untitledNote'));
  useVisibleArea(narrow);

  return (
    <div className={`flex flex-col bg-paper text-ink ${narrow ? 'qipu-visible-area fixed inset-x-0' : 'h-dvh'}`}>
      {/* max-md: until Qipu knows the screen's size, a phone sees neither the computer's bar nor its sidebar. */}
      {narrow ? (
        <PhoneHeader />
      ) : (
        <div className="shrink-0 max-md:h-14 max-md:overflow-hidden max-md:bg-cream">
          <div className="max-md:hidden">
            <TopBar />
          </div>
        </div>
      )}
      <div className="relative flex min-h-0 flex-1">
        {sidebarOpen &&
          (narrow ? (
            <div className="absolute inset-0 z-30">
              <Sidebar />
            </div>
          ) : (
            <aside className="relative shrink-0 border-r border-dust max-md:hidden" style={{ width }}>
              <Sidebar />
              <ResizeHandle edge="right" width={width} onWidth={setWidth} initial={LEFT_PANEL.initial} label={t('resize')} />
            </aside>
          ))}
        <main className="min-h-0 min-w-0 flex-1" inert={(narrow && sidebarOpen) || undefined}>
          {children}
        </main>
      </div>
      {narrow && inLibrary && <PhoneBar />}
      <JumpBox />
      <ExtensionBridge />
      {BROWSER_LIBRARY && <ResumeSignOut />}
    </div>
  );
}

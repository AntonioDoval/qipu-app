'use client';

// Which side panels are open, shared by every screen. Remembered in this browser,
// toggled with ⌃⌘S (sidebar) and ⌃⌘I (right panel); see lib/shortcuts.ts. On a phone the sidebar is
// the Browse screen and the panel a sheet: closed at first on every page, and not remembered.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { shortcutFor } from '@/lib/shortcuts';
import { useMediaQuery, useStored } from '@/lib/useStored';

interface ShellState {
  sidebarOpen: boolean;
  panelOpen: boolean;
  /** Phone-width screen: the phone's version of every screen (components/phone). */
  narrow: boolean;
  toggleSidebar: () => void;
  togglePanel: () => void;
  closeSidebarIfNarrow: () => void;
  /** Show or hide a panel whatever it was (the tour). */
  setSidebar: (open: boolean) => void;
  setPanel: (open: boolean) => void;
}

const ShellContext = createContext<ShellState | null>(null);

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const narrow = useMediaQuery('(max-width: 767px)');
  const [wideSidebarOpen, setWideSidebarOpen] = useStored('qipu.shell.sidebar', true);
  const [widePanelOpen, setWidePanelOpen] = useStored('qipu.shell.panel', true);
  // The page where each was opened on a phone: going to another page leaves them closed.
  const pathname = usePathname();
  const [sidebarOn, setSidebarOn] = useState<string | null>(null);
  const [panelOn, setPanelOn] = useState<string | null>(null);
  const sidebarOpen = narrow ? sidebarOn === pathname : wideSidebarOpen;
  const panelOpen = narrow ? panelOn === pathname : widePanelOpen;

  const setSidebar = useCallback(
    (open: boolean) => (narrow ? setSidebarOn(open ? pathname : null) : setWideSidebarOpen(open)),
    [narrow, pathname, setWideSidebarOpen],
  );
  const setPanel = useCallback(
    (open: boolean) => (narrow ? setPanelOn(open ? pathname : null) : setWidePanelOpen(open)),
    [narrow, pathname, setWidePanelOpen],
  );

  const toggleSidebar = useCallback(() => setSidebar(!sidebarOpen), [sidebarOpen, setSidebar]);
  const togglePanel = useCallback(() => setPanel(!panelOpen), [panelOpen, setPanel]);
  const closeSidebarIfNarrow = useCallback(() => {
    if (narrow) setSidebarOn(null);
  }, [narrow]);

  // ⌃⌘S / ⌃⌘I (Ctrl+Alt+S / Ctrl+Alt+I): letters, so they work on any keyboard layout.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = shortcutFor(e);
      if (!action) return;
      e.preventDefault();
      if (action === 'toggleSidebar') toggleSidebar();
      else togglePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSidebar, togglePanel]);

  const value = useMemo(
    () => ({ sidebarOpen, panelOpen, narrow, toggleSidebar, togglePanel, closeSidebarIfNarrow, setSidebar, setPanel }),
    [sidebarOpen, panelOpen, narrow, toggleSidebar, togglePanel, closeSidebarIfNarrow, setSidebar, setPanel],
  );
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error('useShell must be used inside <ShellProvider>');
  return ctx;
}

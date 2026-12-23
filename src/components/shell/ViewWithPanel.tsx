'use client';

// A screen's main content plus its right panel, which the top-bar button shows or hides.
// On a phone the content takes the whole screen and the panel comes up over it as a sheet.

import { Sheet } from '@/components/ui/Sheet';
import { useShell } from './ShellProvider';
import { RIGHT_PANEL, ResizeHandle, usePanelWidth } from './ResizeHandle';
import { useTranslations } from 'next-intl';

export function ViewWithPanel(props: {
  children: React.ReactNode;
  panel: React.ReactNode;
  panelLabel: string;
  /** On a phone: buttons kept at the foot of the sheet. */
  sheetFooter?: React.ReactNode;
  /** On a phone: the sheet as tall as it can be. */
  sheetTall?: boolean;
  /** On a phone: the person closed the sheet. */
  onSheetClose?: () => void;
}) {
  const { panelOpen, narrow, setPanel } = useShell();
  const [width, setWidth] = usePanelWidth(RIGHT_PANEL);
  const t = useTranslations('shell');
  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{props.children}</div>
      {panelOpen && narrow && props.panel && (
        <Sheet title={props.panelLabel} hideTitle onClose={() => (setPanel(false), props.onSheetClose?.())} footer={props.sheetFooter} tall={props.sheetTall}>
          <div className="qipu-larger">{props.panel}</div>
        </Sheet>
      )}
      {panelOpen && !narrow && (
        // max-md: a phone gets this page from the server before Qipu knows its size.
        <aside aria-label={props.panelLabel} data-tour="details" className="relative flex shrink-0 border-l border-dust bg-paper max-md:hidden" style={{ width }}>
          <ResizeHandle edge="left" width={width} onWidth={setWidth} initial={RIGHT_PANEL.initial} label={t('resize')} />
          <div className="min-w-0 flex-1 overflow-y-auto p-5">{props.panel}</div>
        </aside>
      )}
    </div>
  );
}

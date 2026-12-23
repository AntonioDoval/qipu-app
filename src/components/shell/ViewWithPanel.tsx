'use client';

// A screen's main content plus its right panel, which the top-bar button shows or hides.
// On phone-width screens the panel goes below the content.

import { useShell } from './ShellProvider';
import { RIGHT_PANEL, ResizeHandle, usePanelWidth } from './ResizeHandle';
import { useTranslations } from 'next-intl';

export function ViewWithPanel(props: { children: React.ReactNode; panel: React.ReactNode; panelLabel: string }) {
  const { panelOpen, narrow } = useShell();
  const [width, setWidth] = usePanelWidth(RIGHT_PANEL);
  const t = useTranslations('shell');
  return (
    <div className={narrow ? 'h-full overflow-y-auto' : 'flex h-full min-h-0'}>
      <div className={narrow ? '' : 'flex min-h-0 min-w-0 flex-1 flex-col'}>{props.children}</div>
      {panelOpen && (
        <aside
          aria-label={props.panelLabel}
          data-tour="details"
          className={narrow ? 'border-t border-dust bg-paper p-4' : 'relative flex shrink-0 border-l border-dust bg-paper'}
          style={narrow ? undefined : { width }}
        >
          {narrow ? (
            props.panel
          ) : (
            <>
              <ResizeHandle edge="left" width={width} onWidth={setWidth} initial={RIGHT_PANEL.initial} label={t('resize')} />
              <div className="min-w-0 flex-1 overflow-y-auto p-5">{props.panel}</div>
            </>
          )}
        </aside>
      )}
    </div>
  );
}

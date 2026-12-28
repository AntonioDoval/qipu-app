'use client';

// The graph's own options: a small floating card in the graph's top left corner that can be hidden
// (like Obsidian's). The choices are saved on the device, by the Library, which builds the graph.

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { ReferenceScanDialog } from './ReferenceScanDialog';
import { ChevronDown, ChevronUp } from '@/components/ui/icons';
import { DEFAULT_LINES, type LineKind } from '@/lib/graph';
import { useStored } from '@/lib/useStored';

export interface GraphOptionsState {
  lines: Record<LineKind, boolean>;
  tags: boolean;
  projects: boolean;
  hideOrphans: boolean;
}
export const DEFAULT_GRAPH_OPTIONS: GraphOptionsState = { lines: DEFAULT_LINES, tags: false, projects: false, hideOrphans: false };

export function GraphOptionsCard({ options, onChange }: { options: GraphOptionsState; onChange: (next: GraphOptionsState) => void }) {
  const t = useTranslations('library');
  const [open, setOpen] = useStored<boolean>('qipu.graph.optionsOpen', true);
  const lib = useLibrary();
  const lineLabel = { link: 'graphLineLinks', cite: 'graphLineCites', ref: 'graphLineRefs', canvas: 'graphLineCanvas' } as const;
  const scan = lib.referenceScan;
  // Reading the whole library asks first, in a dialog that then shows the progress.
  const [asking, setAsking] = useState<'new' | 'all' | null>(null);
  return (
    <div className="absolute left-3 top-3 w-60 rounded-lg border border-dust bg-paper/95 text-[13px] shadow-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage hover:text-ink"
      >
        {t('graphOptions')}
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 border-t border-sand px-3 py-2.5">
          <p className="text-[11px] uppercase tracking-wider text-stone">{t('graphLines')}</p>
          {(['link', 'cite', 'ref', 'canvas'] as const).filter((k) => k !== 'ref' || lib.referencesAvailable).map((k) => (
            <Toggle key={k} label={t(lineLabel[k])} checked={options.lines[k]} onChange={(v) => onChange({ ...options, lines: { ...options.lines, [k]: v } })} />
          ))}
          {lib.referencesAvailable && (
            <div className="mt-1 flex flex-col gap-1 rounded-md bg-soft px-2 py-1.5 text-[12px]">
              {scan ? (
                <>
                  <span>{t('refScanRunning', { done: scan.done, total: scan.total })}</span>
                  <button type="button" onClick={lib.cancelReferenceScan} className="self-start text-accent hover:underline">
                    {t('refScanStop')}
                  </button>
                </>
              ) : (
                <>
                  <span className="text-stone">
                    {lib.unreadReferences > 0 ? t('refScanUnread', { count: lib.unreadReferences }) : t('refScanUpToDate', { count: lib.references.filter((r) => r.citedItemId && r.status !== 'rejected').length })}
                  </span>
                  <span className="flex flex-wrap gap-x-3 [&>button]:whitespace-nowrap">
                    <button type="button" onClick={() => setAsking('new')} disabled={lib.unreadReferences === 0} className="text-accent hover:underline disabled:cursor-default disabled:text-stone disabled:no-underline">
                      {t('refScanFind')}
                    </button>
                    <button type="button" onClick={() => setAsking('all')} className="text-accent hover:underline">
                      {t('refScanAgain')}
                    </button>
                  </span>
                </>
              )}
            </div>
          )}
          <p className="mt-2 text-[11px] uppercase tracking-wider text-stone">{t('graphDots')}</p>
          <Toggle label={t('graphDotTags')} checked={options.tags} onChange={(v) => onChange({ ...options, tags: v })} />
          <Toggle label={t('graphDotProjects')} checked={options.projects} onChange={(v) => onChange({ ...options, projects: v })} />
          <Toggle label={t('graphHideOrphans')} checked={options.hideOrphans} onChange={(v) => onChange({ ...options, hideOrphans: v })} />
        </div>
      )}
      {asking && <ReferenceScanDialog all={asking === 'all'} onClose={() => setAsking(null)} />}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-accent" />
      {label}
    </label>
  );
}

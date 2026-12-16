'use client';

// Settings → Theme: a small drawing of Qipu (top bar, sidebar, library list, details panel) in the
// chosen theme. It uses the real color tokens, scoped with data-theme, so it always matches the
// app. For System: light on the left half, dark on the right.

import type { ThemeChoice } from '@/lib/theme';

export function ThemePreview({ choice }: { choice: ThemeChoice }) {
  return (
    <div aria-hidden className="relative h-[150px] w-full max-w-[22rem] overflow-hidden rounded-lg border border-dust shadow-sm">
      {choice === 'system' ? (
        <>
          <MiniApp theme="light" />
          <div className="absolute inset-0 [clip-path:polygon(55%_0,100%_0,100%_100%,45%_100%)]">
            <MiniApp theme="dark" />
          </div>
        </>
      ) : (
        <MiniApp theme={choice} />
      )}
    </div>
  );
}

/** Bars stand in for text; the kind colors mark the rows, as in the library. */
function MiniApp({ theme }: { theme: 'light' | 'dark' }) {
  const rows = ['bg-kind-bibliography', 'bg-kind-note', 'bg-kind-source', 'bg-kind-bibliography', 'bg-kind-source'];
  return (
    <div data-theme={theme} className="absolute inset-0 flex flex-col bg-paper">
      {/* top bar */}
      <div className="flex h-[18px] shrink-0 items-center gap-1.5 border-b border-dust bg-cream px-2">
        <span className="h-1.5 w-6 rounded-full bg-ink" />
        <span className="ml-auto h-1.5 w-3 rounded-full bg-stone" />
      </div>
      <div className="flex min-h-0 flex-1">
        {/* sidebar */}
        <div className="flex w-[22%] shrink-0 flex-col gap-1.5 border-r border-dust bg-cream p-2">
          <span className="h-1.5 w-4/5 rounded-full bg-sage" />
          <span className="h-1.5 w-3/5 rounded-full bg-stone" />
          <span className="h-2 w-1/2 rounded-full bg-sand" />
          <span className="h-2 w-2/3 rounded-full bg-sand" />
        </div>
        {/* library list */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1.5 px-2 py-1.5">
            <span className="h-2 w-10 rounded-full bg-ink" />
            <span className="ml-auto h-2.5 w-7 rounded bg-accent" />
          </div>
          {rows.map((kind, i) => (
            <div key={i} className={`flex items-center gap-1.5 border-t border-sand px-2 py-[5px] ${i === 1 ? 'bg-soft' : ''}`}>
              <span className={`h-1.5 w-1.5 shrink-0 rounded-sm ${kind}`} />
              <span className="h-1 rounded-full bg-ink" style={{ width: `${[55, 40, 62, 48, 35][i]}%` }} />
              <span className="ml-auto h-1 w-4 rounded-full bg-stone" />
            </div>
          ))}
        </div>
        {/* details panel */}
        <div className="flex w-[26%] shrink-0 flex-col gap-1.5 border-l border-dust bg-paper p-2">
          <span className="h-1 w-1/2 rounded-full bg-kind-note" />
          <span className="h-1.5 w-full rounded-full bg-ink" />
          <span className="h-1 w-3/4 rounded-full bg-sage" />
          <span className="mt-1 h-3 w-full rounded border border-dust bg-surface" />
          <span className="h-1.5 w-2/3 rounded-full bg-sand" />
        </div>
      </div>
    </div>
  );
}

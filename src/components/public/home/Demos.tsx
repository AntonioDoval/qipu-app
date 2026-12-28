'use client';

// Small drawn copies of Qipu's screens for the homepage (decided 2026-12-16): library, reader, note,
// matrix and the files in Drive. They copy the app's own look (top bar, back button, toolbars,
// table and matrix layout) and are always light, even when the page is dark (decided 2026-12-16).
// They are pictures, not working screens: each is one image for screen readers (role="img" + a
// description) and nothing inside can be clicked or focused.
// The motion (globals.css, .qh-*) plays only while a demo is on screen and never for people who ask
// their system for less motion; without motion each demo shows its finished state.
// Sample data: real classic works from several disciplines; the fieldwork material is invented.

import { useTranslations } from 'next-intl';
import {
  ArrowLeft, AtSign, Bold, ChevronRight, Columns3, Download, DriveIcon, FolderClosed, Hash, Heading1, Heading2, Highlighter,
  ITEM_ICONS, Italic, KIND_COLORS, Link2, List, ListOrdered, PanelLeft, PanelRight, PdfIcon, Plus, Search, SlidersHorizontal,
} from '@/components/ui/icons';
import type { ItemKind } from '@/data/types';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';
import { useInView } from './useInView';

/** A highlight colour as the reader shows it: the colour, half see-through. */
const hl = (i: number) => `${HIGHLIGHT_DEFAULTS[i]}80`;

export const DEMOS = ['library', 'reading', 'notes', 'matrix', 'files'] as const;
export type DemoKey = (typeof DEMOS)[number];

function ItemGlyph({ kind, type, size = 14 }: { kind: ItemKind; type: string; size?: number }) {
  const Icon = ITEM_ICONS[`${kind}/${type}`] ?? ITEM_ICONS[kind];
  return <Icon size={size} className={`shrink-0 ${KIND_COLORS[kind]}`} />;
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-full bg-sand px-2 py-px text-[12px] text-ink/80">{children}</span>;
}

/** Qipu's top bar: panel toggles, the name, and while an item is open ← Library, its type and name. */
function AppBar({ item }: { item?: { kind: ItemKind; type: string; name: string } }) {
  const t = useTranslations('home.demo');
  const tt = useTranslations('types');
  return (
    <div className="flex h-10 items-center gap-2 border-b border-sand bg-cream px-3">
      <PanelLeft size={15} className="shrink-0 text-sage" />
      <span className="font-display text-[16px] font-semibold">Qipu</span>
      {item && (
        <>
          <span className="ml-1 flex shrink-0 items-center gap-1 rounded-md border border-dust bg-surface px-2 py-0.5 font-ui text-[12px]">
            <ArrowLeft size={12} />
            <span className="hidden sm:inline">{t('library')}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[12px]">
            <ItemGlyph kind={item.kind} type={item.type} size={12} />
            {tt(item.type)}
          </span>
          <span className="min-w-0 truncate text-[12.5px]">{item.name}</span>
        </>
      )}
      <PanelRight size={15} className="ml-auto shrink-0 text-sage" />
    </div>
  );
}

/** The window every demo sits in. Always light, like a page of paper. */
function DemoWindow({ label, children }: { label: string; children: React.ReactNode }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      data-theme="light"
      data-inview={inView ? '' : undefined}
      className="qh-demo overflow-hidden rounded-xl border border-dust bg-paper text-ink shadow-[0_18px_50px_-24px_rgb(0_0_0/0.35)]"
    >
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

// ── Library ──────────────────────────────────────────────────────────────────

export function LibraryDemo() {
  const t = useTranslations('home.demo');
  const tt = useTranslations('types');
  // match: whether the row answers the search for "work" (rows that don't, fade out).
  const rows: { kind: ItemKind; type: string; title: string; author: string; match: boolean; pdf?: boolean; marks?: boolean }[] = [
    { kind: 'source', type: 'interview', title: t('interviewM'), author: 'M.', match: true, marks: true },
    { kind: 'bibliography', type: 'book', title: 'The Human Condition', author: 'Arendt', match: true, pdf: true, marks: true },
    { kind: 'bibliography', type: 'book', title: 'La distinction', author: 'Bourdieu', match: false, pdf: true },
    { kind: 'source', type: 'document', title: t('fieldnotes'), author: '', match: true, marks: true },
    { kind: 'bibliography', type: 'article-journal', title: 'Deep Play', author: 'Geertz', match: false, pdf: true },
    { kind: 'note', type: 'note', title: t('noteTitle'), author: '', match: true },
  ];

  return (
    <DemoWindow label={t('libraryLabel')}>
      <AppBar />
      <div className="flex items-center justify-between px-4 pb-2.5 pt-3">
        <span className="flex items-baseline gap-2">
          <span className="font-display text-[17px] font-semibold">{t('library')}</span>
          <span className="text-[12px] text-stone">{t('items', { count: rows.length })}</span>
        </span>
        <span className="flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 font-ui text-[12.5px] text-paper">
          <Plus size={13} /> {t('add')}
        </span>
      </div>
      <div className="flex items-center gap-2 px-4 pb-3">
        <span className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-dust bg-surface px-2.5 py-1.5">
          <Search size={14} className="shrink-0 text-stone" />
          <span className="qh-type text-[13px]">{t('query')}</span>
          <span className="qh-caret -ml-1.5 h-4 w-px bg-ink" />
        </span>
        <span className="hidden items-center gap-1 rounded-md border border-dust bg-surface px-2 py-1.5 font-ui text-[12.5px] sm:flex">
          <SlidersHorizontal size={13} /> {t('filter')}
        </span>
        <Columns3 size={15} className="hidden text-sage sm:block" />
      </div>
      <div className="border-t border-sand text-[13px]">
        <div className="grid grid-cols-[96px_minmax(0,1fr)_34px] gap-3 border-b border-sand px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-stone sm:grid-cols-[104px_minmax(0,1fr)_72px_34px]">
          <span>{t('colType')}</span>
          <span>{t('colTitle')}</span>
          <span className="hidden sm:block">{t('colAuthors')}</span>
          <span>{t('colHas')}</span>
        </div>
        {rows.map((r) => (
          <div
            key={r.title}
            className={`grid grid-cols-[96px_minmax(0,1fr)_34px] items-center gap-3 border-b border-sand/70 px-4 py-2 last:border-0 sm:grid-cols-[104px_minmax(0,1fr)_72px_34px] ${r.match ? '' : 'qh-dim'}`}
          >
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10.5px] text-sage">
              <ItemGlyph kind={r.kind} type={r.type} size={13} />
              <span className="truncate">{tt(r.type)}</span>
            </span>
            <span className="truncate font-display font-medium">{r.title}</span>
            <span className="hidden truncate font-display text-sage sm:block">{r.author}</span>
            <span className="flex items-center gap-1 text-stone">
              {r.pdf && <PdfIcon size={12} />}
              {r.marks && <Highlighter size={12} />}
            </span>
          </div>
        ))}
      </div>
    </DemoWindow>
  );
}

// ── Reader ───────────────────────────────────────────────────────────────────

export function ReaderDemo() {
  const t = useTranslations('home.demo');
  return (
    <DemoWindow label={t('readerLabel')}>
      <AppBar item={{ kind: 'source', type: 'document', name: t('fieldnotesShort') }} />
      <div className="flex items-center gap-3 border-b border-sand px-4 py-1.5 font-mono text-[11px] text-sage">
        <span>{t('words', { count: 214 })}</span>
        <span>−</span>
        <span>100%</span>
        <span>+</span>
      </div>
      <div className="relative bg-sand/70 px-4 py-4 sm:px-7">
        <div className="mx-auto max-w-[400px] bg-surface px-5 pb-5 pt-5 shadow-sm sm:px-7 sm:pb-20">
          <p className="font-mono text-[10px] uppercase tracking-wider text-kind-source">{t('fieldnotesType')}</p>
          <p className="mt-1 font-display text-[17px] font-semibold leading-snug">{t('fieldnotes')}</p>
          <p className="mt-0.5 text-[12px] text-sage">2026-03-14</p>
          <div className="my-3 h-px bg-sand" />
          <p className="font-text text-[13.5px] leading-[1.7]">
            {t('readerP2a')}{' '}
            {t.rich('quoted', {
              text: t('quote'),
              hl: (c) => (
                <span className="qh-sweep rounded-[2px]" style={{ backgroundImage: `linear-gradient(${hl(0)}, ${hl(0)})` }}>
                  {c}
                </span>
              ),
            })}
            {t('readerP2b')}
          </p>
        </div>
        {/* The card that opens on a highlight: colour, tags, make a note. */}
        <div className="qh-in-3 ml-auto mt-3 flex w-fit flex-col gap-2 rounded-lg border border-dust bg-surface p-2.5 text-[12px] shadow-lg sm:absolute sm:bottom-6 sm:right-[10%] sm:mt-0">
          <div className="flex items-center gap-1.5">
            {HIGHLIGHT_DEFAULTS.map((c, i) => (
              <span key={c} className={`h-4 w-4 rounded-full ${i === 0 ? 'ring-2 ring-ink/60 ring-offset-1 ring-offset-surface' : ''}`} style={{ background: c }} />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Hash size={12} className="text-stone" />
            <Tag>{t('tagWork')}</Tag>
            <Tag>{t('tagTime')}</Tag>
          </div>
          <span className="flex items-center gap-1.5 rounded-md bg-accent px-2 py-1 font-ui text-paper">
            <Highlighter size={12} />
            {t('makeNote')}
          </span>
        </div>
      </div>
    </DemoWindow>
  );
}

// ── Note ─────────────────────────────────────────────────────────────────────

export function NoteDemo() {
  const t = useTranslations('home.demo');
  // The editor's toolbar, in its groups: headings · bold, italic · lists · tag, link, cite.
  const groups = [[Heading1, Heading2], [Bold, Italic], [List, ListOrdered], [Hash, Link2, AtSign]];
  return (
    <DemoWindow label={t('noteLabel')}>
      <AppBar item={{ kind: 'note', type: 'note', name: t('noteTitle') }} />
      <div className="flex items-center justify-between gap-2 border-b border-sand px-3 py-1.5">
        <div className="flex items-center gap-1.5 text-sage">
          {groups.map((g, i) => (
            <span key={i} className={`items-center gap-1.5 rounded-md bg-sand/60 px-1.5 py-1 ${i === 0 ? 'hidden sm:flex' : 'flex'}`}>
              {g.map((Tool, j) => (
                <Tool key={j} size={13} />
              ))}
            </span>
          ))}
        </div>
        <span className="whitespace-nowrap text-[11.5px] text-stone">{t('savedNow')}</span>
      </div>
      <div className="px-5 pb-5 pt-4 sm:px-7">
        <p className="font-display text-[22px] font-semibold leading-tight">{t('noteTitle')}</p>
        <p className="mt-1 flex items-center gap-1 text-[12.5px] text-stone">
          <ChevronRight size={12} /> {t('properties')}
        </p>
        <p className="mt-3 font-text text-[13.5px] leading-[1.7]">
          {t('noteP1')} <span className="qh-in-1 text-accent">(Arendt 1958)</span>. {t('noteP2')}
        </p>
        <blockquote className="mt-2 border-l-2 border-dust pl-3 font-text text-[13.5px] leading-[1.65]">
          {t.rich('quoted', {
            text: t('quote'),
            hl: (c) => (
              <span className="rounded-[2px]" style={{ background: hl(0) }}>
                {c}
              </span>
            ),
          })}{' '}
          <span className="qh-in-2 text-accent">(M. 2026, p. 2)</span>
        </blockquote>
        <p className="mt-3 font-text text-[13.5px] leading-[1.7]">
          <span className="text-accent underline decoration-dust underline-offset-2">{t('matrixTitle')}</span>{' '}
          <span className="qh-in-3 inline-flex gap-1">
            <Tag>#{t('tagWork')}</Tag>
            <Tag>#{t('tagCare')}</Tag>
          </span>
          <span className="qh-caret ml-0.5 inline-block h-4 w-px translate-y-0.5 bg-ink" />
        </p>
      </div>
    </DemoWindow>
  );
}

// ── Matrix ───────────────────────────────────────────────────────────────────

/** A passage in a cell, as the matrix shows it: page, then the text with the matching word marked. */
function Passage({ color, page, before, word, after, className = '' }: { color: number; page: string; before: string; word: string; after: string; className?: string }) {
  return (
    <span className={`block border-l-2 py-0.5 pl-2 leading-snug ${className}`} style={{ borderColor: HIGHLIGHT_DEFAULTS[color] }}>
      <span className="font-mono text-[10.5px] text-stone">{page}</span> …{before}
      <span className="rounded-[2px] bg-soft px-0.5">{word}</span>
      {after}…
    </span>
  );
}

export function MatrixDemo() {
  const t = useTranslations('home.demo');
  const none = <span className="text-[12px] italic text-stone">{t('noMatches')}</span>;
  const rows: { type: string; who: string; title: string; work: React.ReactNode; care: React.ReactNode }[] = [
    {
      type: 'interview',
      who: 'M. 2026',
      title: t('interviewMShort'),
      work: <Passage color={0} page="p. 3" before={t('matrixQ1a')} word={t('tagWork')} after={t('matrixQ1b')} />,
      care: <Passage color={3} page="p. 5" before={t('matrixQ2a')} word={t('tagCare')} after={t('matrixQ2b')} />,
    },
    {
      type: 'document',
      who: t('fieldnotesWho'),
      title: t('assembly'),
      work: <Passage color={0} page="p. 2" before={t('matrixQ3a')} word={t('tagWork')} after={t('matrixQ3b')} className="qh-in-2" />,
      care: none,
    },
    {
      type: 'interview',
      who: 'L. 2026',
      title: t('interviewLShort'),
      work: none,
      care: <Passage color={3} page="p. 1" before={t('matrixQ4a')} word={t('tagCare')} after={t('matrixQ4b')} />,
    },
  ];
  return (
    <DemoWindow label={t('matrixLabel')}>
      <AppBar item={{ kind: 'note', type: 'matrix', name: t('matrixTitle') }} />
      <div className="flex items-center gap-3 border-b border-sand px-4 py-1.5 text-[12px] text-sage">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-full bg-dust" /> {t('hideEmpty')}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <Download size={12} /> {t('download')}
        </span>
      </div>
      <div className="px-4 pb-4 pt-3">
        <p className="font-display text-[20px] font-semibold leading-tight">{t('matrixTitle')}</p>
        <p className="mb-2.5 mt-0.5 text-[12px] text-sage">{t('matrixCount')}</p>
        <div className="border-t border-sand text-[12.5px]">
          <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)] border-b border-sand font-mono text-[10px] uppercase tracking-wider text-stone">
            <span className="py-2 pr-2">{t('colSource')}</span>
            <span className="flex items-center gap-1 border-l border-sand px-2 py-2 normal-case tracking-normal text-ink">
              <Search size={11} className="text-stone" /> {t('tagWork')}
            </span>
            <span className="flex items-center gap-1 border-l border-sand px-2 py-2 normal-case tracking-normal text-ink">
              <Search size={11} className="text-stone" /> {t('tagCare')}
            </span>
          </div>
          {rows.map((r) => (
            <div key={r.who} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)] border-b border-sand/70 last:border-0">
              <span className="flex items-start gap-1.5 py-2 pr-2">
                <span className="mt-[3px]">
                  <ItemGlyph kind="source" type={r.type} size={12} />
                </span>
                <span className="min-w-0 leading-snug">
                  {r.who}
                  <span className="block text-[11.5px] text-sage">{r.title}</span>
                </span>
              </span>
              <span className="border-l border-sand/70 px-2 py-2">{r.work}</span>
              <span className="border-l border-sand/70 px-2 py-2">{r.care}</span>
            </div>
          ))}
        </div>
      </div>
    </DemoWindow>
  );
}

// ── Files in Drive ───────────────────────────────────────────────────────────

export function FilesDemo() {
  const t = useTranslations('home.demo');
  // depth 0 = in the Qipu folder; 1 = inside a subfolder. `appear` staggers them in (qh-in-1…3).
  const files: { name: string; ext: string; depth: number; folder?: boolean; appear?: number }[] = [
    { name: 'Arendt_1958', ext: 'pdf', depth: 0 },
    { name: t('fieldnotesFile'), ext: 'md', depth: 0, appear: 1 },
    { name: t('notesFolder'), ext: '', depth: 0, folder: true },
    { name: t('noteTitle'), ext: 'md', depth: 1, appear: 2 },
    { name: t('referencesFolder'), ext: '', depth: 0, folder: true },
    { name: '@arendt1958', ext: 'md', depth: 1, appear: 3 },
  ];
  return (
    <DemoWindow label={t('filesLabel')}>
      <div className="flex h-10 items-center gap-2 border-b border-sand bg-cream px-3 text-[13px] text-sage">
        <DriveIcon size={15} /> {t('myDrive')} <ChevronRight size={12} /> <span className="text-ink">Qipu</span>
      </div>
      <div className="px-4 py-2 text-[13.5px]">
        {files.map((f) => (
          <div
            key={f.name}
            className={`flex items-center gap-2.5 border-b border-sand/60 py-2 last:border-0 ${f.appear ? `qh-in-${f.appear}` : ''}`}
            style={{ paddingLeft: f.depth * 22 }}
          >
            {f.folder ? (
              <FolderClosed size={16} className="text-stone" />
            ) : (
              <span className="w-[34px] shrink-0 rounded-sm bg-sand px-1 text-center font-mono text-[9.5px] uppercase text-sage">{f.ext}</span>
            )}
            <span className="truncate">
              {f.name}
              {f.ext && <span className="text-stone">.{f.ext}</span>}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-sand px-4 py-3">
        {['PDF', 'Markdown', 'BibTeX', 'CSL-JSON'].map((f) => (
          <span key={f} className="rounded-full border border-dust px-2 py-0.5 font-mono text-[10.5px] text-sage">
            {f}
          </span>
        ))}
      </div>
    </DemoWindow>
  );
}

export const DEMO_COMPONENTS: Record<DemoKey, () => React.JSX.Element> = {
  library: LibraryDemo,
  reading: ReaderDemo,
  notes: NoteDemo,
  matrix: MatrixDemo,
  files: FilesDemo,
};

'use client';

// What a search found inside one item, under its title in the library and in a matrix cell (spec §7): annotations
// first (their color, page and tags), then plain text (grey, "p. 12" or "text"). The first few show;
// "+ N more" shows the rest. Each passage opens the reader at that place.

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { splitSnippet } from '@/lib/format';
import { annotationColor } from '@/lib/pdfColors';
import type { Item } from '@/data';
import { passageHref, type SearchPassage } from '@/lib/searchResults';
import { tagLabel } from '@/lib/tags';
import { useLibrary } from './LibraryProvider';
import { printedPage } from '@/components/reader/geometry';

/** Passages shown before "+ N more". */
const FIRST = 3;

/** A PDF page as printed (what the reader cites), from the item's first page or page range. */
export const printedPageOf = (item: Item | undefined, page: number) =>
  printedPage({ page, pdfLabel: null, firstPage: typeof item?.metadata.firstPage === 'number' ? item.metadata.firstPage : null, pagesField: item?.csl.page, pageCount: item?.pageCount ?? null });

/**
 * `otherPages`: pages of the PDF that also match but came without passages (a large search); a link
 * (`otherPagesHref`) opens the reader's own search there.
 */
export function Passages({
  passages,
  colors,
  otherPages = 0,
  otherPagesHref,
  pendingPages = 0,
}: {
  passages: SearchPassage[];
  colors: readonly string[];
  otherPages?: number;
  otherPagesHref?: string;
  /** Pages whose passages are still loading. */
  pendingPages?: number;
}) {
  const t = useTranslations('library');
  const [open, setOpen] = useState(false);
  const shown = open ? passages : passages.slice(0, FIRST);
  const more = passages.length - FIRST;
  return (
    <div className="mt-1 flex flex-col gap-0.5" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <ul className="flex flex-col gap-0.5">
        {shown.map((p) => (
          <Passage key={p.key} passage={p} colors={colors} />
        ))}
      </ul>
      {more > 0 && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="self-start rounded px-1 text-[0.85em] text-accent hover:bg-soft">
          {open ? t('passagesLess') : t('passagesMore', { count: more })}
        </button>
      )}
      {pendingPages > 0 && (
        <span className="px-1 text-[0.85em] text-stone" role="status">
          {t('passagesLoading', { count: pendingPages })}
        </span>
      )}
      {otherPages > 0 &&
        (otherPagesHref ? (
          <Link href={otherPagesHref} className="self-start px-1 text-[0.85em] text-stone hover:text-ink hover:underline">
            {t('otherPages', { count: otherPages })}
          </Link>
        ) : (
          <span className="px-1 text-[0.85em] text-stone">{t('otherPages', { count: otherPages })}</span>
        ))}
    </div>
  );
}

function Passage({ passage: p, colors }: { passage: SearchPassage; colors: readonly string[] }) {
  const t = useTranslations('library');
  const lib = useLibrary();
  const tagColor = useTagColor();
  const a = p.annotation;
  const tags = a ? lib.tagPathsByAnnotation.get(a.id) ?? [] : [];
  const where = a?.locator || (p.page != null ? t('page', { page: printedPageOf(lib.itemById(p.itemId), p.page) }) : a ? '' : t('passageInText'));
  return (
    <li className="flex gap-2 text-[0.9em] leading-snug">
      <span
        aria-hidden
        className={`w-[3px] shrink-0 self-stretch rounded-full ${a ? '' : 'bg-dust'}`}
        style={a ? { background: annotationColor(a, colors) } : undefined}
      />
      <div className="min-w-0 flex-1">
        <Link
          href={passageHref(p)}
          title={a ? t('openAnnotation') : t('openPassage')}
          className={`line-clamp-3 hover:underline hover:decoration-dust hover:underline-offset-2 ${a ? 'text-ink' : 'text-sage'}`}
        >
          {where && <span className="mr-1.5 font-mono text-[0.85em] text-stone">{where}</span>}
          {splitSnippet(p.snippet).map((part, k) =>
            part.match ? (
              <mark key={k} className="rounded-sm bg-soft px-0.5 text-ink">
                {part.text}
              </mark>
            ) : (
              <span key={k}>{part.text}</span>
            ),
          )}
        </Link>
        {tags.length > 0 && (
          <span className="mt-0.5 flex flex-wrap gap-1">
            {tags.map((path) => (
              <TagBadge key={path} path={path} label={tagLabel(path)} color={tagColor(path)} size="sm" />
            ))}
          </span>
        )}
      </div>
    </li>
  );
}

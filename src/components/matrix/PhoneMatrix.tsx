'use client';

// A matrix on a phone: a whole table does not fit, so it is read one column at a time, with the
// sources one under another. Rows, columns and comments are changed on a computer.

import Link from 'next/link';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Passages } from '@/components/library/Passages';
import { KindIcon } from '@/components/shell/KindIcon';
import type { Item } from '@/data';
import { columnLabel, matrixRowLabel, type MatrixCells, type MatrixSettings } from '@/lib/matrix';
import { itemHref } from '@/lib/itemHref';

export function PhoneMatrix(props: {
  title: string;
  settings: MatrixSettings;
  rows: Item[];
  cells: MatrixCells;
  colors: string[];
  searching: boolean;
  textError: boolean;
}) {
  const t = useTranslations('matrix');
  const tPhone = useTranslations('phone');
  const { settings, rows, cells } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const column = settings.columns.find((c) => c === picked) ?? settings.columns[0];
  const passagesOf = (row: Item) => cells.get(row.id)?.get(column) ?? [];
  const commentOf = (row: Item) => settings.comments.find((c) => c.row === row.id && c.column === column)?.text;
  // Sources with something in this column first; the others are only named, at the end.
  const filled = rows.filter((r) => passagesOf(r).length || commentOf(r));
  const empty = rows.filter((r) => !filled.includes(r));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-dust px-5 pb-3 pt-4">
        <h1 className="font-display text-[25px] font-semibold leading-tight tracking-tight">{props.title}</h1>
        <p className="mt-1 text-[14px] leading-snug text-sage">{tPhone('matrixHint')}</p>
        {settings.columns.length > 0 && (
          <div role="tablist" aria-label={tPhone('columns')} className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
            {settings.columns.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={c === column}
                onClick={() => setPicked(c)}
                className="font-body h-11 max-w-[70vw] shrink-0 truncate rounded-[10px] border border-dust bg-surface px-4 text-[15px] aria-selected:border-accent aria-selected:bg-soft aria-selected:font-semibold aria-selected:text-accent"
              >
                {columnLabel(settings, c, t('unnamedSearch'))}
              </button>
            ))}
          </div>
        )}
      </div>
      {/* A new column starts at its top. */}
      <div key={column} className="qipu-safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
        {props.searching && (
          <p role="status" className="pt-3 text-[14px] text-sage">
            {t('searchingText')}
          </p>
        )}
        {props.textError && <p className="pt-3 text-[14px] text-danger">{t('textError')}</p>}
        {!rows.length && <p className="py-6 text-[15px] text-sage">{t('emptyRows')}</p>}
        {rows.length > 0 && !settings.columns.length && <p className="py-6 text-[15px] text-sage">{tPhone('noColumns')}</p>}
        <ul>
          {column !== undefined &&
            filled.map((row) => {
              const comment = settings.showComments ? commentOf(row) : undefined;
              return (
                <li key={row.id} className="border-b border-sand py-3.5">
                  <Link href={itemHref(row.id)} className="flex min-h-9 items-center gap-2 text-[16px] font-semibold">
                    <KindIcon kind={row.kind} type={row.type} size={16} />
                    <span className="min-w-0 truncate">{matrixRowLabel(row)}</span>
                  </Link>
                  <div className="text-[15.5px] leading-normal [&_li]:py-1">
                    <Passages passages={passagesOf(row)} colors={props.colors} />
                  </div>
                  {comment && <p className="mt-2 rounded-lg bg-cream px-3 py-2 text-[15px] italic">{comment}</p>}
                </li>
              );
            })}
        </ul>
        {column !== undefined && empty.length > 0 && !props.searching && (
          <section className="py-4 text-[14px] text-sage">
            <h2 className="mb-1">{tPhone('nothingHere')}</h2>
            <p className="leading-relaxed">{empty.map(matrixRowLabel).join(' · ')}</p>
          </section>
        )}
      </div>
    </div>
  );
}

'use client';

// A short searchable list with "Create «…»" at the end: pick an existing tag or project, or make a
// new one from what was typed. Arrow keys move, Enter picks (or creates when nothing matches).

import { useMemo, useState } from 'react';
import { foldText } from '@/lib/format';
import { Plus } from '@/components/ui/icons';

export interface PickOption {
  id: string;
  label: string;
  /** Shown in grey at the end (how many items). */
  count?: number;
}

export function SearchPick(props: {
  options: PickOption[];
  placeholder: string;
  /** "Create tag «x»" (leave out, with onCreate, for a pick-only list). */
  createLabel?: (text: string) => string;
  emptyLabel: string;
  icon: React.ReactNode;
  busy?: boolean;
  onPick: (option: PickOption) => void;
  onCreate?: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [index, setIndex] = useState(0);
  const q = foldText(text.trim());
  const matches = useMemo(() => {
    const list = q ? props.options.filter((o) => foldText(o.label).includes(q)) : props.options;
    return [...list].sort((a, b) => Number(!foldText(b.label).startsWith(q)) - Number(!foldText(a.label).startsWith(q)) || a.label.localeCompare(b.label));
  }, [props.options, q]);
  const canCreate = !!props.onCreate && !!q && !props.options.some((o) => foldText(o.label) === q);
  const rows = matches.length + (canCreate ? 1 : 0);
  const choose = (i: number) => {
    if (props.busy) return;
    if (i < matches.length) props.onPick(matches[i]);
    else if (canCreate) props.onCreate?.(text.trim());
  };

  return (
    <div className="flex flex-col gap-1.5">
      <input
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (rows) setIndex((i) => (e.key === 'ArrowDown' ? (i + 1) % rows : (i - 1 + rows) % rows));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (rows) choose(Math.min(index, rows - 1));
          }
        }}
        placeholder={props.placeholder}
        aria-label={props.placeholder}
        className="rounded-md border border-dust bg-surface px-2 py-1 text-[13px] outline-none max-md:px-3 max-md:py-2.5 placeholder:text-stone focus:border-accent2"
      />
      <ul role="listbox" aria-label={props.placeholder} className="flex max-h-60 flex-col overflow-y-auto max-md:max-h-none">
        {matches.map((o, i) => (
          <li key={o.id} role="option" aria-selected={i === index}>
            <button
              type="button"
              disabled={props.busy}
              onClick={() => choose(i)}
              onMouseEnter={() => setIndex(i)}
              className={`font-body flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] max-md:py-2.5 max-md:text-[16px] ${i === index ? 'bg-softer' : ''}`}
            >
              <span className="shrink-0 text-sage">{props.icon}</span>
              <span className="truncate">{o.label}</span>
              {o.count != null && <span className="ml-auto shrink-0 font-mono text-[11px] text-stone">{o.count}</span>}
            </button>
          </li>
        ))}
        {canCreate && (
          <li role="option" aria-selected={index === matches.length}>
            <button
              type="button"
              disabled={props.busy}
              onClick={() => choose(matches.length)}
              onMouseEnter={() => setIndex(matches.length)}
              className={`font-body flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] max-md:py-2.5 max-md:text-[16px] text-accent ${index === matches.length ? 'bg-softer' : ''}`}
            >
              <Plus size={13} className="shrink-0" />
              <span className="truncate">{props.createLabel?.(text.trim())}</span>
            </button>
          </li>
        )}
        {rows === 0 && <li className="px-2 py-1.5 text-[13px] italic text-sage">{props.emptyLabel}</li>}
      </ul>
    </div>
  );
}

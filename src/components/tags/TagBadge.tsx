'use client';

// A tag shown as a badge: the tag's color (or its parent's) as background, black or white text
// for contrast. Used in the sidebar, the library list and the details panel.

import { useCallback, useMemo } from 'react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { readableOn } from '@/lib/color';
import { effectiveTagColor } from '@/lib/tags';

/** Look up the color a tag shows with (own or inherited). */
export function useTagColor(): (path: string) => string | null {
  const { tags } = useLibrary();
  const colorByPath = useMemo(() => new Map(tags.map((t) => [t.path.toLowerCase(), t.color])), [tags]);
  return useCallback((path: string) => effectiveTagColor(path, colorByPath), [colorByPath]);
}

export function TagBadge(props: {
  path: string;
  /** Text shown (defaults to the full path). */
  label?: string;
  color: string | null;
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const style = props.color ? { background: props.color, color: readableOn(props.color) } : undefined;
  const cls = [
    'inline-flex min-w-0 max-w-full items-center truncate whitespace-nowrap rounded-full px-2 leading-snug',
    props.size === 'md' ? 'py-[2px] text-[12.5px]' : 'py-px text-[0.85em]',
    props.color ? 'hover:brightness-95' : 'bg-sand text-ink hover:bg-dust',
    props.active ? 'ring-2 ring-accent2 ring-offset-1 ring-offset-paper' : '',
    props.className ?? '',
  ].join(' ');
  const text = props.label ?? props.path;
  return props.onClick ? (
    <button type="button" onClick={props.onClick} title={props.path} className={cls} style={style}>
      <span className="truncate">{text}</span>
    </button>
  ) : (
    <span title={props.path} className={cls} style={style}>
      <span className="truncate">{text}</span>
    </span>
  );
}

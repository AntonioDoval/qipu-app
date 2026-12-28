'use client';

// A tag shown as a badge: the tag's color (or its parent's) as background, black or white text
// for contrast. Used in the sidebar, the library list and the details panel.

import { useCallback, useMemo } from 'react';
import { X } from '@/components/ui/icons';
import { useLibrary } from '@/components/library/LibraryProvider';
import { readableOn } from '@/lib/color';
import { effectiveTagColor, tagLabel } from '@/lib/tags';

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
  /** Shows a small × that removes the tag (e.g. from one item). */
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const style = props.color ? { background: props.color, color: readableOn(props.color) } : undefined;
  const cls = [
    'inline-flex min-w-0 max-w-full items-center truncate whitespace-nowrap rounded-full px-2 font-body leading-snug',
    props.size === 'md' ? 'py-[2px] text-[12px]' : 'py-px text-[0.85em]',
    props.color ? 'hover:brightness-95' : 'bg-sand text-ink hover:bg-dust',
    props.active ? 'ring-2 ring-accent2 ring-offset-1 ring-offset-paper' : '',
    props.className ?? '',
  ].join(' ');
  const text = tagLabel(props.label ?? props.path);
  if (props.onRemove) {
    return (
      <span title={tagLabel(props.path)} className={`${cls} gap-0.5 pr-1`} style={style}>
        <button type="button" onClick={props.onClick} className="truncate font-body">
          {text}
        </button>
        <button type="button" onClick={props.onRemove} aria-label={props.removeLabel} title={props.removeLabel} className="grid h-4 w-4 shrink-0 place-items-center rounded-full opacity-60 hover:opacity-100">
          <X size={11} />
        </button>
      </span>
    );
  }
  return props.onClick ? (
    <button type="button" onClick={props.onClick} title={tagLabel(props.path)} className={cls} style={style}>
      <span className="truncate">{text}</span>
    </button>
  ) : (
    <span title={tagLabel(props.path)} className={cls} style={style}>
      <span className="truncate">{text}</span>
    </span>
  );
}

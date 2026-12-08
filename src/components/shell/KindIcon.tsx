import type { ItemKind } from '@/data';
import { ITEM_ICONS, KIND_COLORS, iconKey } from '@/components/ui/icons';

/**
 * One icon per kind of item (Bibliography, Sources, Notes), in its color. With the item's type,
 * bibliography that is not a book (an article, a chapter…) shows a page instead of a book.
 */
export function KindIcon({ kind, type, size = 15, className = '' }: { kind: ItemKind; type?: string; size?: number; className?: string }) {
  const Icon = ITEM_ICONS[iconKey(kind, type)];
  return <Icon size={size} aria-hidden className={`shrink-0 ${KIND_COLORS[kind]} ${className}`} />;
}

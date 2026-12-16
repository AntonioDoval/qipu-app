import type { ItemKind } from '@/data';
import { ITEM_ICONS, KIND_COLORS, iconKey } from '@/components/ui/icons';

/**
 * The icon of an item, in its kind's color: its type's own icon, or its kind's general icon
 * for a type without one (see icons.tsx).
 */
export function KindIcon({ kind, type, size = 15, className = '' }: { kind: ItemKind; type?: string; size?: number; className?: string }) {
  const Icon = ITEM_ICONS[iconKey(kind, type)];
  return <Icon size={size} aria-hidden className={`shrink-0 ${KIND_COLORS[kind]} ${className}`} />;
}

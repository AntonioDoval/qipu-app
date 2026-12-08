import type { ItemKind } from '@/data';
import { KIND_COLORS, KIND_ICONS } from '@/components/ui/icons';

/** One icon per kind of item (Bibliography, Sources, Notes), in its color. */
export function KindIcon({ kind, size = 15, className = '' }: { kind: ItemKind; size?: number; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return <Icon size={size} aria-hidden className={`shrink-0 ${KIND_COLORS[kind]} ${className}`} />;
}

'use client';

// While the server sends the library or an item (loading.tsx), the page shows the same card as
// NavigationProvider, in its place: "Opening… / the item's title". It fades in after 0.3 s, so a
// quick move doesn't flicker.

import { usePathname } from 'next/navigation';
import { cardFor, useCardTitle, WaitCard } from './NavigationProvider';

export function PageLoading() {
  const pathname = usePathname();
  const titleOf = useCardTitle();
  const card = cardFor(pathname, titleOf) ?? { doing: 'opening' as const };
  return (
    <div className="flex justify-center px-4 pt-[22vh]">
      <WaitCard doing={card.doing} title={card.title} className="animate-wait-in" />
    </div>
  );
}

'use client';

// Which screen is showing: the library or an open item. Moving inside an item (to a highlight or a
// page of it) is still the same screen.

import { usePathname, useSearchParams } from 'next/navigation';
import { itemIdOf, screenOf } from '@/lib/itemHref';

const useHere = () => `${usePathname()}?${useSearchParams()}`;

/** The screen's address ("/library", or the open item's). */
export function useScreen(): string {
  return screenOf(useHere());
}

/** The open item, or null in the library. */
export function useOpenItemId(): string | null {
  return itemIdOf(useHere());
}

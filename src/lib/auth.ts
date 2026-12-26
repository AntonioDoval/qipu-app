// Session actions used by screens (they never call Supabase directly).
import { getData } from '@/data';
import { createClient } from '@/lib/supabase/client';
import { checkSignedIn, type SignedIn } from './signInCheck';
import { THEME_KEY } from './theme';

/** Is someone signed in here? (See signInCheck.ts.) */
export const signedIn = (): Promise<SignedIn> => checkSignedIn(createClient().auth);

export async function signOut(): Promise<void> {
  await createClient().auth.signOut();
  // PDFs kept in this browser belong to this person: remove them.
  const { clearFileCache } = await import('./pdf/fileCache');
  await clearFileCache();
}

/**
 * Browser library: sign out and delete the library from this browser (Drive is not touched). Signing
 * out comes first, so no Qipu tab can open a new, empty library; they all go to the front page.
 */
export async function signOutAndErase(): Promise<void> {
  const { inBrowser } = getData();
  await inBrowser?.unsaved(); // the database is open: after signing out it could not be
  await signOut();
  await inBrowser?.erase();
  // Small things kept apart that say what was read: recent items, folded headings, reading places…
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) if (/^qipu[.:]/.test(key) && key !== THEME_KEY) store.removeItem(key);
  }
}

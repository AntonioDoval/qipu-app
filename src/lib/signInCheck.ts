// Is someone signed in? Asked in the browser when Qipu opens (components/shell/SignInGate.tsx),
// because its screens are made in advance and the same for everybody.

import { isAuthApiError, type AuthError } from '@supabase/supabase-js';

/** 'unknown': it could not be asked (no connection…). The session is kept, to ask again. */
export type SignedIn = 'yes' | 'no' | 'unknown';

interface Auth {
  getSession(): Promise<{ data: { session: object | null }; error: AuthError | null }>;
  signOut(options: { scope: 'local' }): Promise<unknown>;
}

/**
 * Reads the session kept in this browser; it only calls Supabase when it has to be renewed (about
 * once an hour). "No" only when there is none or Supabase refused it: then what is left of it is
 * cleared, so the front page doesn't take it for a good one and send the person back here.
 */
export async function checkSignedIn(auth: Auth): Promise<SignedIn> {
  try {
    const { data, error } = await auth.getSession();
    if (data.session) return 'yes';
    // 429: too many requests, not a refusal.
    if (error && !(isAuthApiError(error) && error.status < 500 && error.status !== 429)) return 'unknown';
    await auth.signOut({ scope: 'local' });
    return 'no';
  } catch {
    return 'unknown';
  }
}

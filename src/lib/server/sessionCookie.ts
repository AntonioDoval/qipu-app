// Server only. Keeps Google's keys out of the browser's sign-in cookie.
//
// Right after signing in, Supabase's library saves everything Google sent in that cookie, which
// the page's code can read: also the long-lived Drive key, unencrypted, until the session is
// renewed (about an hour). Qipu keeps that key encrypted in the database, so the copy is not needed.

import type { AuthError, Session } from '@supabase/supabase-js';

interface AuthClient {
  auth: { setSession(tokens: { access_token: string; refresh_token: string }): Promise<{ error: AuthError | null }> };
}

/** Saves the session again with only Supabase's own tokens. False if it could not (the cookie may still hold Google's keys). */
export async function dropGoogleTokens(supabase: AuthClient, session: Session): Promise<boolean> {
  try {
    const { error } = await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
    if (error) console.error('Could not rewrite the session cookie:', error.message);
    return !error;
  } catch (e) {
    console.error('Could not rewrite the session cookie:', e instanceof Error ? e.message : String(e));
    return false;
  }
}

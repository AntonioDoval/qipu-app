// Server only. Exchanges the stored Google refresh token for a short-lived access token.

export class GoogleRevokedError extends Error {
  constructor() {
    super('Google access was revoked or expired.');
    this.name = 'GoogleRevokedError';
  }
}

/** Google kept the key but without Drive access (the Drive box was left unticked on its consent screen). */
export class GoogleScopeMissingError extends Error {
  constructor() {
    super('Google did not grant access to Drive files.');
    this.name = 'GoogleScopeMissingError';
  }
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

/** True when Google's list of granted scopes (space-separated) is known and lacks Drive. */
export function lacksDriveScope(scope: string | undefined): boolean {
  return typeof scope === 'string' && !scope.split(/\s+/).includes(DRIVE_SCOPE);
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresIn: number }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured on the server.');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; scope?: string; error?: string };
  if (body.error === 'invalid_grant') throw new GoogleRevokedError();
  if (!res.ok || !body.access_token) throw new Error(`Google token request failed (${res.status} ${body.error ?? ''})`);
  if (lacksDriveScope(body.scope)) throw new GoogleScopeMissingError();
  return { accessToken: body.access_token, expiresIn: body.expires_in ?? 3600 };
}

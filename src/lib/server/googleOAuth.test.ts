import { describe, expect, it } from 'vitest';
import { lacksDriveScope } from './googleOAuth';

describe('lacksDriveScope', () => {
  it('is false when Drive was granted', () => {
    expect(lacksDriveScope('openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file')).toBe(false);
  });
  it('is true when only sign-in was granted', () => {
    expect(lacksDriveScope('openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile')).toBe(true);
  });
  it('is false when Google does not say (nothing to judge by)', () => {
    expect(lacksDriveScope(undefined)).toBe(false);
  });
});

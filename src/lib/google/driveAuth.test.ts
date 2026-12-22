import { describe, expect, it } from 'vitest';
import { DriveNotConnectedError, driveScopeMissing, isMissingScopeError } from './driveAuth';

// What Drive answers when the token has no Drive permission.
const scopeBody = {
  error: {
    code: 403,
    message: 'Request had insufficient authentication scopes.',
    status: 'PERMISSION_DENIED',
    details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }],
  },
};

describe('isMissingScopeError', () => {
  it('recognises Drive refusing a token without the Drive permission', () => {
    expect(isMissingScopeError(403, scopeBody)).toBe(true);
  });
  it('leaves other refusals alone', () => {
    expect(isMissingScopeError(403, { error: { message: 'The user does not have sufficient permissions for this file.' } })).toBe(false);
    expect(isMissingScopeError(404, scopeBody)).toBe(false);
    expect(isMissingScopeError(403, null)).toBe(false);
  });
});

describe('DriveNotConnectedError', () => {
  it('remembers when the cause is the missing Drive permission', () => {
    expect(new DriveNotConnectedError().missingScope).toBe(false);
    expect(driveScopeMissing()).toBe(false);
    expect(new DriveNotConnectedError(true).missingScope).toBe(true);
    expect(driveScopeMissing()).toBe(true);
  });
});

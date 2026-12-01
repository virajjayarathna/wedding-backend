import { createPreviewToken, PREVIEW_TOKEN_TTL_SECONDS, verifyPreviewToken } from './preview-token.util';

// Mirrors the invite site's TOKEN_PATTERN (wedding-client-frontend/src/lib/backend.server.ts):
// a preview token that fails it never reaches the API.
const CLIENT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{2,128}$/;

describe('preview-token.util', () => {
  const now = new Date('2026-12-01T10:00:00Z');

  it('round-trips the wedding id', () => {
    const { token } = createPreviewToken('cmb1abcdefghijklmnopqrstu', now);
    expect(verifyPreviewToken(token, now)).toBe('cmb1abcdefghijklmnopqrstu');
  });

  it('fits the invite site token pattern', () => {
    const { token } = createPreviewToken('cmb1abcdefghijklmnopqrstu', now);
    expect(token).toMatch(CLIENT_TOKEN_PATTERN);
  });

  it('reports the expiry it enforces', () => {
    const { expiresAt } = createPreviewToken('w1', now);
    expect(expiresAt.getTime()).toBe(now.getTime() + PREVIEW_TOKEN_TTL_SECONDS * 1000);
  });

  it('rejects an expired token', () => {
    const { token, expiresAt } = createPreviewToken('w1', now);
    expect(verifyPreviewToken(token, expiresAt)).toBeNull();
  });

  it('rejects a token whose payload was swapped for another wedding', () => {
    const { token } = createPreviewToken('w1', now);
    const other = createPreviewToken('w2', now).token;
    const sigLen = 3 + 22; // prefix + signature
    const forged = token.slice(0, sigLen) + other.slice(sigLen);
    expect(verifyPreviewToken(forged, now)).toBeNull();
  });

  it('rejects a tampered signature', () => {
    const { token } = createPreviewToken('w1', now);
    const flipped = token.slice(0, 5) + (token[5] === 'A' ? 'B' : 'A') + token.slice(6);
    expect(verifyPreviewToken(flipped, now)).toBeNull();
  });

  it('rejects slugs, guest tokens and junk', () => {
    expect(verifyPreviewToken('mj', now)).toBeNull();
    expect(verifyPreviewToken('pv_', now)).toBeNull();
    expect(verifyPreviewToken('pv_short', now)).toBeNull();
    expect(verifyPreviewToken('x'.repeat(40), now)).toBeNull();
  });
});

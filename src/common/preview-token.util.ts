import { createHmac, timingSafeEqual } from 'crypto';
import { config } from '../config/env';

/**
 * Short-lived signed tokens that let a logged-in admin view their own invite
 * page before it is published. Issued by GET /admin/wedding/preview-token,
 * accepted by the public /invite/:token endpoints in place of a guest token.
 *
 * Format: `pv_` + base64url(16-byte HMAC-SHA256) + base64url(`${weddingId}.${exp}`).
 * The signature has a fixed length (22 chars), so no separator is needed —
 * which matters because the invite site only forwards tokens matching
 * /^[A-Za-z0-9_-]{2,128}$/. Slugs can't collide with the prefix: they're
 * lowercase/digits/hyphens only, never `_`.
 *
 * The key is derived from JWT_SECRET with a fixed label, so a preview token
 * can never be confused with (or forged from) a session JWT, and no extra
 * env var is needed. Rotating JWT_SECRET revokes every outstanding preview.
 */

export const PREVIEW_TOKEN_PREFIX = 'pv_';
export const PREVIEW_TOKEN_TTL_SECONDS = 2 * 60 * 60;

const SIG_BYTES = 16;
const SIG_CHARS = 22; // base64url length of 16 bytes, unpadded

function previewKey(): Buffer {
  return createHmac('sha256', config.jwt.secret).update('invite-preview-token-v1').digest();
}

function sign(payload: string): Buffer {
  return createHmac('sha256', previewKey()).update(payload).digest().subarray(0, SIG_BYTES);
}

export function createPreviewToken(weddingId: string, now: Date = new Date()): { token: string; expiresAt: Date } {
  const exp = Math.floor(now.getTime() / 1000) + PREVIEW_TOKEN_TTL_SECONDS;
  const payload = `${weddingId}.${exp}`;
  const token = PREVIEW_TOKEN_PREFIX + sign(payload).toString('base64url') + Buffer.from(payload).toString('base64url');
  return { token, expiresAt: new Date(exp * 1000) };
}

/** Returns the wedding id if `token` is a valid, unexpired preview token; otherwise null. */
export function verifyPreviewToken(token: string, now: Date = new Date()): string | null {
  if (!token.startsWith(PREVIEW_TOKEN_PREFIX)) return null;
  const body = token.slice(PREVIEW_TOKEN_PREFIX.length);
  if (body.length <= SIG_CHARS) return null;

  const sig = Buffer.from(body.slice(0, SIG_CHARS), 'base64url');
  const payload = Buffer.from(body.slice(SIG_CHARS), 'base64url').toString('utf8');
  if (sig.length !== SIG_BYTES || !timingSafeEqual(sig, sign(payload))) return null;

  const dot = payload.lastIndexOf('.');
  if (dot <= 0) return null;
  const weddingId = payload.slice(0, dot);
  const exp = Number(payload.slice(dot + 1));
  if (!Number.isInteger(exp) || exp * 1000 <= now.getTime()) return null;

  return weddingId;
}

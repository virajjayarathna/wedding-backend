import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const CLIENT_IP_HEADER = 'x-client-ip';

export interface TrackableRequest {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Key a request is rate-limited under.
 *
 * The guest invite site renders server-side, so its calls to this API all
 * arrive from the one Next.js server IP — keyed on req.ip, every guest of
 * every wedding would share a single throttle bucket. When (and only when)
 * the caller proves it is that server with the shared INTERNAL_API_KEY, the
 * guest's real IP it forwards in X-Client-IP is used instead. A request
 * without the key, with a wrong key, or with a malformed IP falls back to
 * req.ip, so a browser can't pick its own bucket by sending the header.
 */
export function resolveClientTracker(req: TrackableRequest, internalApiKey: string): string {
  const fallback = req.ip ?? 'unknown';
  if (!internalApiKey) return fallback;

  const presented = firstHeader(req.headers[INTERNAL_KEY_HEADER]);
  if (!presented || !safeEqual(presented, internalApiKey)) return fallback;

  const clientIp = firstHeader(req.headers[CLIENT_IP_HEADER])?.trim();
  return clientIp && isIP(clientIp) ? clientIp : fallback;
}

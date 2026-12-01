import { resolveClientTracker } from './client-tracker.util';

const KEY = 'shared-secret-key';

describe('resolveClientTracker', () => {
  it('uses req.ip when no internal key is configured', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-internal-key': KEY, 'x-client-ip': '203.0.113.9' } };
    expect(resolveClientTracker(req, '')).toBe('10.0.0.1');
  });

  it('uses the forwarded client IP when the internal key matches', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-internal-key': KEY, 'x-client-ip': '203.0.113.9' } };
    expect(resolveClientTracker(req, KEY)).toBe('203.0.113.9');
  });

  it('ignores the forwarded IP when the key is wrong', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-internal-key': 'nope', 'x-client-ip': '203.0.113.9' } };
    expect(resolveClientTracker(req, KEY)).toBe('10.0.0.1');
  });

  it('ignores the forwarded IP when it is missing the key header entirely', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-client-ip': '203.0.113.9' } };
    expect(resolveClientTracker(req, KEY)).toBe('10.0.0.1');
  });

  it('ignores a malformed forwarded IP', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-internal-key': KEY, 'x-client-ip': 'not-an-ip' } };
    expect(resolveClientTracker(req, KEY)).toBe('10.0.0.1');
  });

  it('accepts IPv6 client IPs', () => {
    const req = { ip: '10.0.0.1', headers: { 'x-internal-key': KEY, 'x-client-ip': '2001:db8::1' } };
    expect(resolveClientTracker(req, KEY)).toBe('2001:db8::1');
  });
});

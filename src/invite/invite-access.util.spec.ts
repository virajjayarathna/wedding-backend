import { assertInviteAccessible, inviteGraceDeadline } from './invite-access.util';
import { GoneError, NotFoundError } from '../common/errors';

describe('assertInviteAccessible', () => {
  const weddingDate = new Date('2026-01-01');

  it('throws NotFoundError for a SUSPENDED admin', () => {
    expect(() => assertInviteAccessible({ status: 'SUSPENDED', subscriptionEnd: null }, weddingDate)).toThrow(
      NotFoundError,
    );
  });

  it('throws NotFoundError for a PENDING admin', () => {
    expect(() => assertInviteAccessible({ status: 'PENDING', subscriptionEnd: null }, weddingDate)).toThrow(
      NotFoundError,
    );
  });

  it('allows an EXPIRED admin while still inside the grace window', () => {
    const recentWedding = new Date();
    recentWedding.setDate(recentWedding.getDate() - 5); // 5 days ago, grace is 30
    expect(() => assertInviteAccessible({ status: 'EXPIRED', subscriptionEnd: null }, recentWedding)).not.toThrow();
  });

  it('throws GoneError for an EXPIRED admin once the grace window has passed', () => {
    const oldWedding = new Date();
    oldWedding.setDate(oldWedding.getDate() - 60); // 60 days ago, grace is 30
    expect(() => assertInviteAccessible({ status: 'EXPIRED', subscriptionEnd: null }, oldWedding)).toThrow(GoneError);
  });

  it('allows an ACTIVE admin with no subscription end', () => {
    expect(() => assertInviteAccessible({ status: 'ACTIVE', subscriptionEnd: null }, weddingDate)).not.toThrow();
  });
});

describe('inviteGraceDeadline', () => {
  it('adds 30 days to the wedding date', () => {
    const deadline = inviteGraceDeadline(new Date('2026-01-01'));
    expect(deadline.toISOString().slice(0, 10)).toBe('2026-01-31');
  });
});

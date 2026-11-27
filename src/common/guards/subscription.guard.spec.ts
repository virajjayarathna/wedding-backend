import { ExecutionContext } from '@nestjs/common';
import { SubscriptionGuard } from './subscription.guard';
import { ForbiddenError, UnauthorizedError } from '../errors';

function contextWith(user: { id: string; role: string } | undefined): ExecutionContext {
  const request: any = { user };
  return { switchToHttp: () => ({ getRequest: () => request }) } as ExecutionContext;
}

function prismaStub(admin: unknown) {
  return { admin: { findUnique: jest.fn().mockResolvedValue(admin) } } as any;
}

describe('SubscriptionGuard', () => {
  it('skips the check for a non-ADMIN role (e.g. SUPER_ADMIN)', async () => {
    const guard = new SubscriptionGuard(prismaStub(null));
    await expect(guard.canActivate(contextWith({ id: 'x', role: 'SUPER_ADMIN' }))).resolves.toBe(true);
  });

  it('throws UnauthorizedError when the admin no longer exists', async () => {
    const guard = new SubscriptionGuard(prismaStub(null));
    await expect(guard.canActivate(contextWith({ id: 'admin_1', role: 'ADMIN' }))).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('throws ForbiddenError for a SUSPENDED admin', async () => {
    const guard = new SubscriptionGuard(prismaStub({ status: 'SUSPENDED', subscriptionEnd: null }));
    await expect(guard.canActivate(contextWith({ id: 'admin_1', role: 'ADMIN' }))).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('throws ForbiddenError once subscriptionEnd has passed', async () => {
    const guard = new SubscriptionGuard(
      prismaStub({ status: 'ACTIVE', subscriptionEnd: new Date('2000-01-01') }),
    );
    await expect(guard.canActivate(contextWith({ id: 'admin_1', role: 'ADMIN' }))).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('allows an ACTIVE admin with a future subscriptionEnd', async () => {
    const guard = new SubscriptionGuard(
      prismaStub({ status: 'ACTIVE', subscriptionEnd: new Date('2999-01-01') }),
    );
    await expect(guard.canActivate(contextWith({ id: 'admin_1', role: 'ADMIN' }))).resolves.toBe(true);
  });
});

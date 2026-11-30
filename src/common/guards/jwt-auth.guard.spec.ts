import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UnauthorizedError } from '../errors';

function contextWith(headers: Record<string, string>): ExecutionContext {
  const request: any = { headers };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as ExecutionContext;
}

function prismaStub(tokenVersion: number | null) {
  return { admin: { findUnique: jest.fn().mockResolvedValue(tokenVersion === null ? null : { tokenVersion }) } } as any;
}

describe('JwtAuthGuard', () => {
  const jwtService = new JwtService({ secret: 'test-secret' });

  it('rejects a request with no Authorization header', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(0));
    await expect(guard.canActivate(contextWith({}))).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects a malformed or expired token', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(0));
    await expect(
      guard.canActivate(contextWith({ authorization: 'Bearer not-a-real-token' })),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('attaches the decoded payload to the request for a valid token', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(0));
    const token = jwtService.sign({ id: 'admin_1', email: 'a@example.com', role: 'ADMIN', tokenVersion: 0 });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    const request: any = ctx.switchToHttp().getRequest();
    expect(request.user).toMatchObject({ id: 'admin_1', role: 'ADMIN' });
  });

  it('allows a SUPER_ADMIN token without a tokenVersion check', async () => {
    const prisma = { admin: { findUnique: jest.fn() } } as any;
    const guard = new JwtAuthGuard(jwtService, prisma);
    const token = jwtService.sign({ id: 'super_1', email: 's@example.com', role: 'SUPER_ADMIN' });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.admin.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an ADMIN token whose tokenVersion no longer matches the DB (revoked)', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(1));
    const token = jwtService.sign({ id: 'admin_1', email: 'a@example.com', role: 'ADMIN', tokenVersion: 0 });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects an ADMIN token whose account no longer exists', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(null));
    const token = jwtService.sign({ id: 'admin_1', email: 'a@example.com', role: 'ADMIN', tokenVersion: 0 });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('treats a pre-rollout token with no tokenVersion claim as version 0', async () => {
    const guard = new JwtAuthGuard(jwtService, prismaStub(0));
    const token = jwtService.sign({ id: 'admin_1', email: 'a@example.com', role: 'ADMIN' });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});

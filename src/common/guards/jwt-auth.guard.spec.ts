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

describe('JwtAuthGuard', () => {
  const jwtService = new JwtService({ secret: 'test-secret' });
  const guard = new JwtAuthGuard(jwtService);

  it('rejects a request with no Authorization header', () => {
    expect(() => guard.canActivate(contextWith({}))).toThrow(UnauthorizedError);
  });

  it('rejects a malformed or expired token', () => {
    expect(() => guard.canActivate(contextWith({ authorization: 'Bearer not-a-real-token' }))).toThrow(
      UnauthorizedError,
    );
  });

  it('attaches the decoded payload to the request for a valid token', () => {
    const token = jwtService.sign({ id: 'admin_1', email: 'a@example.com', role: 'ADMIN' });
    const ctx = contextWith({ authorization: `Bearer ${token}` });
    expect(guard.canActivate(ctx)).toBe(true);
    const request: any = ctx.switchToHttp().getRequest();
    expect(request.user).toMatchObject({ id: 'admin_1', role: 'ADMIN' });
  });
});

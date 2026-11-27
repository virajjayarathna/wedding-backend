import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../common/errors';

jest.mock('bcryptjs');

function prismaStub(overrides: Partial<{ superAdmin: unknown; admin: unknown }> = {}) {
  return {
    superAdmin: { findUnique: jest.fn() },
    admin: { findUnique: jest.fn() },
    ...overrides,
  } as any;
}

describe('AuthService', () => {
  const jwtService = new JwtService({ secret: 'test-secret' });

  afterEach(() => jest.resetAllMocks());

  describe('loginSuperAdmin', () => {
    it('throws UnauthorizedError when no super admin has that email', async () => {
      const prisma = prismaStub();
      prisma.superAdmin.findUnique.mockResolvedValue(null);
      const service = new AuthService(prisma, jwtService);
      await expect(service.loginSuperAdmin('x@example.com', 'pw')).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('throws UnauthorizedError on a wrong password', async () => {
      const prisma = prismaStub();
      prisma.superAdmin.findUnique.mockResolvedValue({ id: 's1', email: 'x@example.com', passwordHash: 'hash' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      const service = new AuthService(prisma, jwtService);
      await expect(service.loginSuperAdmin('x@example.com', 'wrong')).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('returns a signed token and user on success', async () => {
      const prisma = prismaStub();
      prisma.superAdmin.findUnique.mockResolvedValue({ id: 's1', email: 'x@example.com', passwordHash: 'hash' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const service = new AuthService(prisma, jwtService);
      const result = await service.loginSuperAdmin('x@example.com', 'correct');
      expect(result.user).toEqual({ id: 's1', email: 'x@example.com', role: 'SUPER_ADMIN' });
      expect(jwtService.verify(result.token)).toMatchObject({ id: 's1', role: 'SUPER_ADMIN' });
    });
  });

  describe('loginAdmin', () => {
    it('throws ForbiddenError for a suspended admin even with the right password', async () => {
      const prisma = prismaStub();
      prisma.admin.findUnique.mockResolvedValue({
        id: 'a1',
        email: 'a@example.com',
        passwordHash: 'hash',
        status: 'SUSPENDED',
      });
      const service = new AuthService(prisma, jwtService);
      await expect(service.loginAdmin('a@example.com', 'pw')).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('getAdminMe', () => {
    it('throws NotFoundError when the admin record is gone', async () => {
      const prisma = prismaStub();
      prisma.admin.findUnique.mockResolvedValue(null);
      const service = new AuthService(prisma, jwtService);
      await expect(service.getAdminMe('a1')).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});

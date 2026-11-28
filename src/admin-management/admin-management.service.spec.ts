import * as bcrypt from 'bcryptjs';
import { AdminManagementService } from './admin-management.service';
import { ConflictError } from '../common/errors';

jest.mock('bcryptjs');

function prismaStub() {
  return {
    admin: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    guest: { count: jest.fn() },
  } as any;
}

describe('AdminManagementService', () => {
  afterEach(() => jest.resetAllMocks());

  describe('createAdmin', () => {
    it('throws ConflictError when the email is already taken', async () => {
      const prisma = prismaStub();
      prisma.admin.findUnique.mockResolvedValue({ id: 'existing' });
      const service = new AdminManagementService(prisma);
      await expect(
        service.createAdmin({
          email: 'a@example.com',
          displayName: 'A',
          temporaryPassword: 'longenough',
        } as any),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('defaults status to ACTIVE when both subscription dates are given, TRIAL otherwise', async () => {
      const prisma = prismaStub();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      const service = new AdminManagementService(prisma);

      await service.createAdmin({
        email: 'a@example.com',
        displayName: 'A',
        temporaryPassword: 'longenough',
        subscriptionStart: '2026-01-01T00:00:00Z',
        subscriptionEnd: '2026-12-31T00:00:00Z',
      } as any);
      expect(prisma.admin.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE' }) }),
      );

      await service.createAdmin({ email: 'b@example.com', displayName: 'B', temporaryPassword: 'longenough' } as any);
      expect(prisma.admin.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'TRIAL' }) }),
      );
    });

    it('marks the new password as temporary, timestamped now', async () => {
      const prisma = prismaStub();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      const service = new AdminManagementService(prisma);

      await service.createAdmin({ email: 'a@example.com', displayName: 'A', temporaryPassword: 'longenough' } as any);
      expect(prisma.admin.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isTemporaryPassword: true, passwordSetAt: expect.any(Date) }),
        }),
      );
    });
  });

  describe('resetAdminPassword', () => {
    it('re-marks the password as temporary so the expiry window restarts', async () => {
      const prisma = prismaStub();
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      const service = new AdminManagementService(prisma);

      await service.resetAdminPassword('a1', 'newlongpassword');
      expect(prisma.admin.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { passwordHash: 'hashed', passwordSetAt: expect.any(Date), isTemporaryPassword: true },
      });
    });
  });

  describe('updateSubscription', () => {
    it('only writes the fields that were actually provided', async () => {
      const prisma = prismaStub();
      const service = new AdminManagementService(prisma);
      await service.updateSubscription('a1', { status: 'SUSPENDED' } as any);
      expect(prisma.admin.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'SUSPENDED' } }),
      );
    });
  });
});

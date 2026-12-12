import * as bcrypt from 'bcryptjs';
import { AdminManagementService } from './admin-management.service';
import { ConflictError } from '../common/errors';

jest.mock('bcryptjs');

function prismaStub() {
  return {
    admin: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    guest: { count: jest.fn() },
  } as any;
}

function adminExpiryStub() {
  return {
    expireLapsedAdmins: jest.fn().mockResolvedValue(0),
    reactivateRenewedAdmins: jest.fn().mockResolvedValue(0),
    disableLapsedTrials: jest.fn().mockResolvedValue(0),
  } as any;
}

function emailServiceStub() {
  return { sendAdminWelcomeEmail: jest.fn().mockResolvedValue(undefined) } as any;
}

function buildService(prisma = prismaStub(), adminExpiry = adminExpiryStub(), email = emailServiceStub()) {
  return { service: new AdminManagementService(prisma, adminExpiry, email), prisma, adminExpiry, email };
}

describe('AdminManagementService', () => {
  afterEach(() => jest.resetAllMocks());

  describe('getAdmin', () => {
    it('uses an explicit select that never exposes credential or session columns', async () => {
      const { service, prisma } = buildService();
      prisma.admin.findUniqueOrThrow.mockResolvedValue({ id: 'a1' });

      await service.getAdmin('a1');

      const args = prisma.admin.findUniqueOrThrow.mock.calls[0][0];
      expect(args.include).toBeUndefined();
      expect(args.select).toEqual(expect.objectContaining({ createdAt: true, wedding: expect.any(Object) }));
      for (const secret of ['passwordHash', 'tokenVersion', 'passwordSetAt', 'isTemporaryPassword', 'mustChangePassword']) {
        expect(args.select).not.toHaveProperty(secret);
      }
    });
  });

  describe('createAdmin', () => {
    it('throws ConflictError when the email is already taken', async () => {
      const { service, prisma } = buildService();
      prisma.admin.findUnique.mockResolvedValue({ id: 'existing' });
      await expect(
        service.createAdmin({
          email: 'a@example.com',
          displayName: 'A',
          temporaryPassword: 'longenough',
        } as any),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('defaults status to ACTIVE when both subscription dates are given, TRIAL otherwise', async () => {
      const { service, prisma } = buildService();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      prisma.admin.create.mockResolvedValue({ id: 'a1', email: 'a@example.com', displayName: 'A', status: 'ACTIVE', ceremonyType: 'WEDDING', subscriptionEnd: null, phone: null });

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

      prisma.admin.create.mockResolvedValue({ id: 'b1', email: 'b@example.com', displayName: 'B', status: 'TRIAL', ceremonyType: 'WEDDING', subscriptionEnd: null, phone: null });
      await service.createAdmin({ email: 'b@example.com', displayName: 'B', temporaryPassword: 'longenough' } as any);
      expect(prisma.admin.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'TRIAL' }) }),
      );
    });

    it('marks the new password as temporary, timestamped now', async () => {
      const { service, prisma } = buildService();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      prisma.admin.create.mockResolvedValue({ id: 'a1', email: 'a@example.com', displayName: 'A', status: 'TRIAL', ceremonyType: 'WEDDING', subscriptionEnd: null, phone: null });

      await service.createAdmin({ email: 'a@example.com', displayName: 'A', temporaryPassword: 'longenough' } as any);
      expect(prisma.admin.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isTemporaryPassword: true, passwordSetAt: expect.any(Date) }),
        }),
      );
    });

    it('fires the welcome email with the plaintext temporary password', async () => {
      const { service, prisma, email } = buildService();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      prisma.admin.create.mockResolvedValue({
        id: 'a1',
        email: 'a@example.com',
        displayName: 'A',
        status: 'TRIAL',
        ceremonyType: 'WEDDING',
        subscriptionEnd: null,
        phone: '+94701234567',
      });

      await service.createAdmin({ email: 'a@example.com', displayName: 'A', temporaryPassword: 'plaintext-pw' } as any);
      expect(email.sendAdminWelcomeEmail).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'a@example.com', temporaryPassword: 'plaintext-pw', phone: '+94701234567' }),
      );
    });

    it('does not fail createAdmin when the welcome email rejects', async () => {
      const { service, prisma, email } = buildService();
      prisma.admin.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      prisma.admin.create.mockResolvedValue({ id: 'a1', email: 'a@example.com', displayName: 'A', status: 'TRIAL', ceremonyType: 'WEDDING', subscriptionEnd: null, phone: null });
      email.sendAdminWelcomeEmail.mockRejectedValue(new Error('smtp down'));

      await expect(
        service.createAdmin({ email: 'a@example.com', displayName: 'A', temporaryPassword: 'longenough' } as any),
      ).resolves.toMatchObject({ id: 'a1' });
    });
  });

  describe('resetAdminPassword', () => {
    it('re-marks the password as temporary so the expiry window restarts', async () => {
      const { service, prisma } = buildService();
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');

      await service.resetAdminPassword('a1', 'newlongpassword');
      expect(prisma.admin.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: {
          passwordHash: 'hashed',
          passwordSetAt: expect.any(Date),
          isTemporaryPassword: true,
          mustChangePassword: true,
          tokenVersion: { increment: 1 },
        },
      });
    });
  });

  describe('forceLogout', () => {
    it('bumps tokenVersion without touching status', async () => {
      const { service, prisma } = buildService();
      prisma.admin.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'a1' });
      await service.forceLogout('a1');
      expect(prisma.admin.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { tokenVersion: { increment: 1 } },
      });
    });
  });

  describe('updateSubscription', () => {
    it('only writes the fields that were actually provided', async () => {
      const { service, prisma } = buildService();
      await service.updateSubscription('a1', {} as any);
      expect(prisma.admin.update).toHaveBeenCalledWith(expect.objectContaining({ data: {} }));
    });

    it('bumps tokenVersion when status moves to SUSPENDED, logging the admin out', async () => {
      const { service, prisma } = buildService();
      await service.updateSubscription('a1', { status: 'SUSPENDED' } as any);
      expect(prisma.admin.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } } }),
      );
    });

    it('bumps tokenVersion when status moves to EXPIRED', async () => {
      const { service, prisma } = buildService();
      await service.updateSubscription('a1', { status: 'EXPIRED' } as any);
      expect(prisma.admin.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'EXPIRED', tokenVersion: { increment: 1 } } }),
      );
    });

    it('does not bump tokenVersion when status moves to ACTIVE', async () => {
      const { service, prisma } = buildService();
      await service.updateSubscription('a1', { status: 'ACTIVE' } as any);
      expect(prisma.admin.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'ACTIVE' } }));
    });
  });

  describe('listAdmins / getDashboard', () => {
    it('refreshes lapsed statuses before querying', async () => {
      const { service, prisma, adminExpiry } = buildService();
      prisma.admin.findMany = jest.fn().mockResolvedValue([]);
      prisma.admin.count.mockResolvedValue(0);

      await service.listAdmins({ page: 1, limit: 20 });
      expect(adminExpiry.expireLapsedAdmins).toHaveBeenCalled();
      expect(adminExpiry.reactivateRenewedAdmins).toHaveBeenCalled();
      expect(adminExpiry.disableLapsedTrials).toHaveBeenCalled();
    });

    it('does not let a failed refresh block the dashboard', async () => {
      const { service, prisma, adminExpiry } = buildService();
      adminExpiry.expireLapsedAdmins.mockRejectedValue(new Error('db down'));
      prisma.admin.count.mockResolvedValue(0);

      await expect(service.getDashboard()).resolves.toMatchObject({ totalAdmins: 0 });
    });
  });
});

import { AdminExpiryService } from './admin-expiry.service';

describe('AdminExpiryService', () => {
  it('moves ACTIVE admins with a past subscriptionEnd to EXPIRED', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) } } as any;
    const service = new AdminExpiryService(prisma);
    const count = await service.expireLapsedAdmins();
    expect(count).toBe(3);
    expect(prisma.admin.updateMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE', subscriptionEnd: { lt: expect.any(Date) } },
      data: { status: 'EXPIRED', tokenVersion: { increment: 1 } },
    });
  });

  it('moves EXPIRED admins whose subscriptionEnd is now in the future back to ACTIVE', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) } } as any;
    const service = new AdminExpiryService(prisma);
    const count = await service.reactivateRenewedAdmins();
    expect(count).toBe(1);
    expect(prisma.admin.updateMany).toHaveBeenCalledWith({
      where: { status: 'EXPIRED', subscriptionEnd: { gte: expect.any(Date) } },
      data: { status: 'ACTIVE' },
    });
  });

  it('suspends TRIAL admins older than the trial period', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) } } as any;
    const service = new AdminExpiryService(prisma);
    const count = await service.disableLapsedTrials();
    expect(count).toBe(2);
    expect(prisma.admin.updateMany).toHaveBeenCalledWith({
      where: { status: 'TRIAL', createdAt: { lt: expect.any(Date) } },
      data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } },
    });
  });

  it('runCheck runs all three sweeps and swallows a failure instead of throwing', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockRejectedValue(new Error('db down')) } } as any;
    const service = new AdminExpiryService(prisma);
    await expect(service.runCheck()).resolves.toBeUndefined();
    expect(prisma.admin.updateMany).toHaveBeenCalledTimes(3);
  });
});

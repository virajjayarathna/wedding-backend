import { AdminExpiryService } from './admin-expiry.service';

function prismaStub(expiredCount: number, trialCount = 0) {
  return {
    admin: {
      updateMany: jest
        .fn()
        .mockResolvedValueOnce({ count: expiredCount })
        .mockResolvedValueOnce({ count: trialCount }),
    },
  } as any;
}

describe('AdminExpiryService', () => {
  it('moves ACTIVE admins with a past subscriptionEnd to EXPIRED', async () => {
    const prisma = prismaStub(3);
    const service = new AdminExpiryService(prisma);
    const count = await service.expireLapsedAdmins();
    expect(count).toBe(3);
    expect(prisma.admin.updateMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE', subscriptionEnd: { lt: expect.any(Date) } },
      data: { status: 'EXPIRED' },
    });
  });

  it('suspends TRIAL admins older than the trial period', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) } } as any;
    const service = new AdminExpiryService(prisma);
    const count = await service.disableLapsedTrials();
    expect(count).toBe(2);
    expect(prisma.admin.updateMany).toHaveBeenCalledWith({
      where: { status: 'TRIAL', createdAt: { lt: expect.any(Date) } },
      data: { status: 'SUSPENDED' },
    });
  });

  it('runCheck runs both sweeps and swallows a failure instead of throwing', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockRejectedValue(new Error('db down')) } } as any;
    const service = new AdminExpiryService(prisma);
    await expect(service.runCheck()).resolves.toBeUndefined();
    expect(prisma.admin.updateMany).toHaveBeenCalledTimes(2);
  });
});

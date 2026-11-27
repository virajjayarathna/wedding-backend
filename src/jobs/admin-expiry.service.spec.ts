import { AdminExpiryService } from './admin-expiry.service';

function prismaStub(count: number) {
  return { admin: { updateMany: jest.fn().mockResolvedValue({ count }) } } as any;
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

  it('runCheck swallows a failure instead of throwing', async () => {
    const prisma = { admin: { updateMany: jest.fn().mockRejectedValue(new Error('db down')) } } as any;
    const service = new AdminExpiryService(prisma);
    await expect(service.runCheck()).resolves.toBeUndefined();
  });
});

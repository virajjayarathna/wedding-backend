import { InviteService } from './invite.service';
import { BadRequestError, NotFoundError } from '../common/errors';

// invite.service.ts transitively imports pdf.service.ts, which imports the
// real (ESM-only) puppeteer package — jest can't parse that without a mock,
// even though none of these tests exercise PDF generation.
jest.mock('puppeteer', () => ({ launch: jest.fn() }));

function prismaStub() {
  return {
    guest: { findUnique: jest.fn(), update: jest.fn() },
    weddingDetails: { findUnique: jest.fn() },
    admin: { findUnique: jest.fn() },
  } as any;
}

function storageStub() {
  return { extractKeyFromUrl: jest.fn(() => null), buildPublicUrl: jest.fn() } as any;
}

describe('InviteService', () => {
  describe('resolveInvite', () => {
    it('throws NotFoundError for a token that matches neither a guest nor a wedding slug', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue(null);
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(service.resolveInvite('bad-token')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws NotFoundError when the wedding is not published', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue({ wedding: { isPublished: false } });
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(service.resolveInvite('tok')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('submitRsvp', () => {
    it('rejects a preview-link token with BadRequestError', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1' });
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(service.submitRsvp('slug-as-token', { rsvpStatus: 'ATTENDING' } as any)).rejects.toBeInstanceOf(
        BadRequestError,
      );
    });

    it('rejects attendingCount above the guest maxAttendants', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue({ maxAttendants: 2, wedding: { isPublished: true } });
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(
        service.submitRsvp('tok', { rsvpStatus: 'ATTENDING', attendingCount: 5 } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
    });

    it('clears attendingCount to null for a non-ATTENDING status', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue({ maxAttendants: 2, wedding: { isPublished: true } });
      const service = new InviteService(prisma, storageStub(), {} as any);
      await service.submitRsvp('tok', { rsvpStatus: 'DECLINING' } as any);
      expect(prisma.guest.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ attendingCount: null, rsvpUpdatedBy: 'GUEST' }) }),
      );
    });
  });
});

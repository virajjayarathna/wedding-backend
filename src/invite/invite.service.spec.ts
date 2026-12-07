import { Readable } from 'stream';
import { InviteService } from './invite.service';
import { BadRequestError, NotFoundError } from '../common/errors';
import { createPreviewToken } from '../common/preview-token.util';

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

function unpublishedWedding() {
  return {
    id: 'w1',
    adminId: 'a1',
    isPublished: false,
    welcomeTemplate: 'garden',
    brideName: 'bhagya',
    groomName: 'viraj',
    weddingDate: new Date('2026-11-21T00:00:00Z'),
    galleryUrls: [],
    rsvpContacts: [],
  };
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

    it('keeps the slug preview gated on publishing (slugs are guessable)', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue(unpublishedWedding());
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(service.resolveInvite('mj')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('serves an unpublished wedding to a signed admin preview token', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue(unpublishedWedding());
      prisma.admin.findUnique.mockResolvedValue({ status: 'ACTIVE', subscriptionEnd: null, ceremonyType: 'CHRISTIAN' });
      const service = new InviteService(prisma, storageStub(), {} as any);

      const { token } = createPreviewToken('w1');
      const data = await service.resolveInvite(token);

      expect(prisma.weddingDetails.findUnique).toHaveBeenCalledWith({ where: { id: 'w1' } });
      expect(data.guest).toMatchObject({ id: 'preview', firstName: 'Preview' });
      expect(data.wedding.brideName).toBe('bhagya');
      // Preview shows the same opening screen guests will get.
      expect(data.wedding.welcomeTemplate).toBe('garden');
    });

    it('rejects a preview token for a wedding that no longer exists', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue(null);
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(service.resolveInvite(createPreviewToken('gone').token)).rejects.toBeInstanceOf(NotFoundError);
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

    it('rejects a signed admin preview token with BadRequestError', async () => {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue(null);
      prisma.weddingDetails.findUnique.mockResolvedValue(null);
      const service = new InviteService(prisma, storageStub(), {} as any);
      await expect(
        service.submitRsvp(createPreviewToken('w1').token, { rsvpStatus: 'ATTENDING' } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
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
  describe('generateInvitePdf', () => {
    function customPdfSetup(pdfSource: string) {
      const prisma = prismaStub();
      prisma.guest.findUnique.mockResolvedValue({
        title: 'MR',
        firstName: 'A',
        lastName: 'B',
        wedding: { ...unpublishedWedding(), isPublished: true, pdfSource, customPdfUrl: 'http://proxy/v1/media/k/x.pdf' },
      });
      prisma.admin.findUnique.mockResolvedValue({ status: 'ACTIVE', subscriptionEnd: null, ceremonyType: 'WEDDING' });
      const storage = {
        extractKeyFromUrl: jest.fn(() => 'k/x.pdf'),
        buildPublicUrl: jest.fn(),
        getObjectStream: jest.fn().mockResolvedValue({ stream: Readable.from([Buffer.from('%PDF-1.4 custom')]) }),
      } as any;
      const pdfService = { generateInvitationPdf: jest.fn().mockResolvedValue(Buffer.from('generated')) } as any;
      return { service: new InviteService(prisma, storage, pdfService), pdfService, storage };
    }

    it('serves the uploaded PDF without rendering when the source is CUSTOM', async () => {
      const { service, pdfService } = customPdfSetup('CUSTOM');
      const { buffer, filename } = await service.generateInvitePdf('tok');
      expect(buffer.toString()).toBe('%PDF-1.4 custom');
      expect(filename).toBe('invitation-bhagya-viraj.pdf');
      expect(pdfService.generateInvitationPdf).not.toHaveBeenCalled();
    });

    it('renders the generated card when the source is GENERATED, even if a custom PDF exists', async () => {
      const { service, pdfService, storage } = customPdfSetup('GENERATED');
      const { buffer } = await service.generateInvitePdf('tok');
      expect(buffer.toString()).toBe('generated');
      expect(storage.getObjectStream).not.toHaveBeenCalled();
      expect(pdfService.generateInvitationPdf).toHaveBeenCalled();
    });
  });
});

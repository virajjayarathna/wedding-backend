import sharp from 'sharp';
import { WeddingService } from './wedding.service';
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors';

function prismaStub() {
  return {
    weddingDetails: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    admin: { findUnique: jest.fn() },
  } as any;
}

/** A real (tiny) image — cover/hero uploads now go through sharp, so fake bytes are rejected. */
function pngBuffer(width = 40, height = 30): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#c9a227' } }).png().toBuffer();
}

function storageStub() {
  return {
    extractKeyFromUrl: jest.fn((url: string) => (url.includes('media') ? 'some/key.jpg' : null)),
    buildPublicUrl: jest.fn((key: string) => `http://proxy/v1/media/${key}`),
    uploadFile: jest.fn().mockResolvedValue({ publicUrl: 'http://proxy/v1/media/new.jpg', key: 'new.jpg' }),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  } as any;
}

describe('WeddingService', () => {
  describe('upsertWedding', () => {
    it('throws ConflictError when another admin already owns the slug', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findFirst.mockResolvedValue({ id: 'other' });
      const service = new WeddingService(prisma, storageStub());
      await expect(
        service.upsertWedding('admin_1', { weddingSlug: 'taken', weddingDate: '2026-01-01T00:00:00Z' } as any),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('uploadPhoto', () => {
    it('rejects an unknown purpose', async () => {
      const service = new WeddingService(prismaStub(), storageStub());
      await expect(service.uploadPhoto('admin_1', 'not-a-purpose', 'image/jpeg', Buffer.from(''))).rejects.toBeInstanceOf(
        BadRequestError,
      );
    });

    it('rejects a disallowed mime type', async () => {
      const service = new WeddingService(prismaStub(), storageStub());
      await expect(service.uploadPhoto('admin_1', 'cover', 'application/pdf', Buffer.from(''))).rejects.toBeInstanceOf(
        BadRequestError,
      );
    });

    it('writes the resolved field for a single-image purpose and deletes the old object', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ coverPhotoUrl: 'http://proxy/v1/media/old.jpg' });
      const storage = storageStub();
      const service = new WeddingService(prisma, storage);

      const result = await service.uploadPhoto('admin_1', 'cover', 'image/png', await pngBuffer());

      expect(result.publicUrl).toBe('http://proxy/v1/media/new.jpg');
      expect(prisma.weddingDetails.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { coverPhotoUrl: 'http://proxy/v1/media/new.jpg' } }),
      );
      expect(storage.deleteObject).toHaveBeenCalledWith('some/key.jpg');
    });

    it.each([
      ['cover', 2400, 1350],
      ['hero', 2000, 1330],
    ])('crops and resizes a %s upload to %ix%i JPEG', async (purpose, width, height) => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({});
      const storage = storageStub();
      const service = new WeddingService(prisma, storage);

      await service.uploadPhoto('admin_1', purpose, 'image/png', await pngBuffer(500, 500));

      const [, , mimeType, stored] = storage.uploadFile.mock.calls[0];
      expect(mimeType).toBe('image/jpeg');
      const meta = await sharp(stored).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', width, height]);
    });

    it('stores gallery photos as uploaded (no resize)', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ galleryUrls: [] });
      const storage = storageStub();
      const service = new WeddingService(prisma, storage);
      const original = await pngBuffer();

      await service.uploadPhoto('admin_1', 'gallery', 'image/png', original);

      expect(storage.uploadFile).toHaveBeenCalledWith('admin_1', 'gallery', 'image/png', original);
    });

    it('appends gallery photos atomically, so parallel uploads cannot drop each other', async () => {
      const prisma = prismaStub();
      const storage = storageStub();
      const service = new WeddingService(prisma, storage);

      await service.uploadPhoto('admin_1', 'gallery', 'image/png', await pngBuffer());

      expect(prisma.weddingDetails.findUnique).not.toHaveBeenCalled();
      expect(prisma.weddingDetails.updateMany).toHaveBeenCalledWith({
        where: { adminId: 'admin_1' },
        data: { galleryUrls: { push: 'http://proxy/v1/media/new.jpg' } },
      });
    });

    it('stores a custom PDF, switches the source to CUSTOM and removes the previous file', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ customPdfUrl: 'http://proxy/v1/media/old.pdf' });
      const storage = storageStub();
      const service = new WeddingService(prisma, storage);
      await service.uploadPhoto('admin_1', 'pdf', 'application/pdf', Buffer.from('%PDF-1.4 body'));
      expect(storage.uploadFile).toHaveBeenCalledWith('admin_1', 'pdf', 'application/pdf', expect.any(Buffer));
      expect(prisma.weddingDetails.updateMany).toHaveBeenCalledWith({
        where: { adminId: 'admin_1' },
        data: { customPdfUrl: 'http://proxy/v1/media/new.jpg', pdfSource: 'CUSTOM' },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith('some/key.jpg');
    });

    it('rejects a PDF upload whose bytes are not a PDF', async () => {
      const storage = storageStub();
      const service = new WeddingService(prismaStub(), storage);
      await expect(service.uploadPhoto('admin_1', 'pdf', 'application/pdf', Buffer.from('<html>'))).rejects.toBeInstanceOf(
        BadRequestError,
      );
      expect(storage.uploadFile).not.toHaveBeenCalled();
    });

    it('rejects a non-PDF file for the pdf purpose', async () => {
      const service = new WeddingService(prismaStub(), storageStub());
      await expect(service.uploadPhoto('admin_1', 'pdf', 'image/png', await pngBuffer())).rejects.toBeInstanceOf(
        BadRequestError,
      );
    });

    it('rejects a cover that is not really an image, with a clear message', async () => {
      const service = new WeddingService(prismaStub(), storageStub());
      await expect(service.uploadPhoto('admin_1', 'cover', 'image/jpeg', Buffer.from('x'))).rejects.toThrow(
        "That file couldn't be read as an image.",
      );
    });
  });

  describe('togglePublish', () => {
    it('throws NotFoundError when the wedding has not been created yet', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue(null);
      const service = new WeddingService(prisma, storageStub());
      await expect(service.togglePublish('admin_1')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('deleteGalleryPhoto', () => {
    const mine = 'http://proxy/v1/media/assets/weddings/admin_1/gallery/1-a.jpg';
    const alsoMine = 'http://proxy/v1/media/assets/weddings/admin_1/gallery/2-b.jpg';

    function setup() {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ galleryUrls: [mine, alsoMine] });
      const storage = storageStub();
      storage.extractKeyFromUrl.mockImplementation((url: string) => url.replace('http://proxy/v1/media/', ''));
      return { prisma, storage, service: new WeddingService(prisma, storage) };
    }

    it('removes exactly that photo and deletes its file', async () => {
      const { prisma, storage, service } = setup();
      await service.deleteGalleryPhoto('admin_1', 'assets/weddings/admin_1/gallery/1-a.jpg');
      expect(prisma.weddingDetails.update).toHaveBeenCalledWith({
        where: { adminId: 'admin_1' },
        data: { galleryUrls: [alsoMine] },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith('assets/weddings/admin_1/gallery/1-a.jpg');
    });

    it('accepts the full photo URL as well as the key', async () => {
      const { storage, service } = setup();
      await service.deleteGalleryPhoto('admin_1', alsoMine);
      expect(storage.deleteObject).toHaveBeenCalledWith('assets/weddings/admin_1/gallery/2-b.jpg');
    });

    it("refuses to delete a file that is not in this admin's gallery", async () => {
      const { prisma, storage, service } = setup();
      await expect(
        service.deleteGalleryPhoto('admin_1', 'assets/weddings/someone_else/gallery/9-z.jpg'),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(storage.deleteObject).not.toHaveBeenCalled();
      expect(prisma.weddingDetails.update).not.toHaveBeenCalled();
    });

    it('does not treat a partial key as a match', async () => {
      const { prisma, storage, service } = setup();
      await expect(service.deleteGalleryPhoto('admin_1', 'gallery')).rejects.toBeInstanceOf(NotFoundError);
      expect(storage.deleteObject).not.toHaveBeenCalled();
      expect(prisma.weddingDetails.update).not.toHaveBeenCalled();
    });
  });
});

import { Inject, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { PrismaService } from '../common/prisma.service';
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors';
import { createPreviewToken } from '../common/preview-token.util';
import {
  AllowedMimeType,
  MEDIA_STORAGE_ADAPTER,
  MediaStorageAdapter,
  UploadPurpose,
} from '../storage/media-storage-adapter.interface';
import { UpsertWeddingDto } from './dto/upsert-wedding.dto';
import { TimelineDto } from './dto/timeline.dto';

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'application/pdf',
] as const;
export const ALLOWED_PURPOSES = ['cover', 'hero', 'gallery', 'audio', 'logo', 'share', 'pdf'] as const;

/**
 * Upload purposes that map 1:1 onto a single URL column on WeddingDetails.
 * Expressed as a lookup rather than a chain of ifs so adding another
 * single-image slot later stays a one-line change.
 */
const SINGLE_IMAGE_FIELDS: Record<string, string> = {
  cover: 'coverPhotoUrl',
  hero: 'heroPhotoUrl',
  logo: 'pdfLogoUrl',
  share: 'sharePreviewUrl',
};

/** Target crop size per purpose — matches the dimension hints shown in the Media tab. */
const RESIZE_TARGETS: Partial<Record<string, { width: number; height: number }>> = {
  cover: { width: 2400, height: 1350 }, // 16:9
  hero: { width: 2000, height: 1330 }, // 3:2
};
const RESIZE_MAX_BYTES = 800 * 1024;

/**
 * Server-side centre-crop + re-encode for cover/hero uploads, so the stored
 * file is a consistent size regardless of what the admin picked — mirrors
 * the client-side canvas crop already done for the share-preview image, but
 * enforced here too since the upload API can be hit directly.
 */
async function resizeToTarget(buffer: Buffer, target: { width: number; height: number }): Promise<Buffer> {
  const base = sharp(buffer).rotate().resize(target.width, target.height, { fit: 'cover', position: 'centre' });
  for (let quality = 85; quality >= 50; quality -= 10) {
    const out = await base.clone().jpeg({ quality }).toBuffer();
    if (out.length <= RESIZE_MAX_BYTES || quality === 50) return out;
  }
  return base.clone().jpeg({ quality: 50 }).toBuffer();
}

@Injectable()
export class WeddingService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MEDIA_STORAGE_ADAPTER) private readonly storage: MediaStorageAdapter,
  ) {}

  private toProxyUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    const key = this.storage.extractKeyFromUrl(url);
    if (!key) return url; // Unknown format, return as-is
    return this.storage.buildPublicUrl(key);
  }

  async getWedding(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({
      where: { adminId },
      include: { _count: { select: { guests: true } } },
    });

    // Drives the wedding/homecoming wording and name order in the editor's
    // preview text and share links. Lives on Admin, set by the superadmin.
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId }, select: { ceremonyType: true } });
    const ceremonyType = admin?.ceremonyType ?? 'WEDDING';

    if (!wedding) return null;

    return {
      ...wedding,
      ceremonyType,
      coverPhotoUrl: this.toProxyUrl(wedding.coverPhotoUrl),
      heroPhotoUrl: this.toProxyUrl(wedding.heroPhotoUrl),
      sharePreviewUrl: this.toProxyUrl(wedding.sharePreviewUrl),
      // pdfLogoUrl was previously returned raw — older records stored a
      // direct s3.amazonaws.com URL, which 403s now that the bucket blocks
      // public access, so route it through the media proxy like every
      // other asset.
      pdfLogoUrl: this.toProxyUrl(wedding.pdfLogoUrl),
      customPdfUrl: this.toProxyUrl(wedding.customPdfUrl),
      galleryUrls: wedding.galleryUrls.map((u) => this.toProxyUrl(u) ?? u),
      musicUrl: this.toProxyUrl(wedding.musicUrl),
    };
  }

  async upsertWedding(adminId: string, body: UpsertWeddingDto) {
    const existing = await this.prisma.weddingDetails.findFirst({
      where: { weddingSlug: body.weddingSlug, adminId: { not: adminId } },
    });
    if (existing) {
      throw new ConflictError('This wedding URL slug is already taken. Please choose another.');
    }

    return this.prisma.weddingDetails.upsert({
      where: { adminId },
      create: { adminId, ...body, weddingDate: new Date(body.weddingDate) },
      update: { ...body, weddingDate: new Date(body.weddingDate) },
    });
  }

  async updateTimeline(adminId: string, body: TimelineDto) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId } });
    if (!wedding) {
      throw new NotFoundError('Wedding details not found. Please create your wedding page first.');
    }

    const updated = await this.prisma.weddingDetails.update({ where: { adminId }, data: { timeline: body.timeline } });
    return { timeline: updated.timeline };
  }

  async uploadPhoto(adminId: string, purpose: string, mimeType: string, buffer: Buffer) {
    if (!ALLOWED_PURPOSES.includes(purpose as (typeof ALLOWED_PURPOSES)[number])) {
      throw new BadRequestError(`Invalid purpose. Must be one of: ${ALLOWED_PURPOSES.join(', ')}`);
    }
    if (!ALLOWED_MIME_TYPES.includes(mimeType as (typeof ALLOWED_MIME_TYPES)[number])) {
      throw new BadRequestError('Invalid file type. Allowed: JPEG, PNG, WebP, MP3, OGG, PDF');
    }
    // The purpose decides what the file may be: a PDF only fits the custom
    // invitation slot, and that slot takes nothing but a PDF.
    if ((purpose === 'pdf') !== (mimeType === 'application/pdf')) {
      throw new BadRequestError(purpose === 'pdf' ? 'Please upload a PDF file.' : 'PDF files can only be used as the custom invitation.');
    }
    // mimetype comes from the client, so check the file's own signature too.
    if (purpose === 'pdf' && buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new BadRequestError("That file isn't a valid PDF.");
    }

    const resizeTarget = RESIZE_TARGETS[purpose];
    let uploadBuffer = buffer;
    let uploadMimeType = mimeType as AllowedMimeType;
    if (resizeTarget && mimeType.startsWith('image/')) {
      try {
        uploadBuffer = await resizeToTarget(buffer, resizeTarget);
        uploadMimeType = 'image/jpeg';
      } catch {
        throw new BadRequestError("That file couldn't be read as an image.");
      }
    }

    const { publicUrl } = await this.storage.uploadFile(
      adminId,
      purpose as UploadPurpose,
      uploadMimeType,
      uploadBuffer,
    );

    if (purpose === 'pdf') {
      // Uploading a custom PDF makes it the one guests download.
      const existing = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { customPdfUrl: true } });
      await this.prisma.weddingDetails.updateMany({
        where: { adminId },
        data: { customPdfUrl: publicUrl, pdfSource: 'CUSTOM' },
      });
      if (existing?.customPdfUrl) await this.deleteOldObject(existing.customPdfUrl);
      return { publicUrl };
    }

    const singleImageField = SINGLE_IMAGE_FIELDS[purpose];
    if (singleImageField) {
      const existing = await this.prisma.weddingDetails.findUnique({
        where: { adminId },
        select: { [singleImageField]: true },
      });
      const oldUrl = existing?.[singleImageField as keyof typeof existing] as string | null | undefined;

      await this.prisma.weddingDetails.updateMany({ where: { adminId }, data: { [singleImageField]: publicUrl } });

      if (oldUrl) await this.deleteOldObject(oldUrl);
    } else if (purpose === 'audio') {
      const existing = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { musicUrl: true } });
      const oldUrl = existing?.musicUrl;

      await this.prisma.weddingDetails.updateMany({
        where: { adminId },
        data: { musicUrl: publicUrl, musicType: 'UPLOAD' },
      });

      if (oldUrl) await this.deleteOldObject(oldUrl);
    } else if (purpose === 'gallery') {
      // Atomic append: a read-then-write of the whole array let parallel
      // uploads overwrite each other and drop photos.
      await this.prisma.weddingDetails.updateMany({
        where: { adminId },
        data: { galleryUrls: { push: publicUrl } },
      });
    }

    return { publicUrl };
  }

  /** Non-fatal: the DB write already succeeded, so a storage-side failure here is only logged. */
  private async deleteOldObject(oldUrl: string): Promise<void> {
    const oldKey = this.storage.extractKeyFromUrl(oldUrl);
    if (!oldKey) return;
    try {
      await this.storage.deleteObject(oldKey);
    } catch (err) {
      console.error('Failed to delete old storage object (non-fatal):', err);
    }
  }

  async deleteGalleryPhoto(adminId: string, rawKey: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { galleryUrls: true } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    // Only ever delete a file that is in *this* admin's gallery, matched by
    // exact key. The key comes from the client, so trusting it would let one
    // admin delete another couple's media, and a substring match would let
    // a short key wipe several entries at once.
    const key = rawKey.startsWith('http') ? (this.storage.extractKeyFromUrl(rawKey) ?? rawKey) : rawKey;
    const updatedGallery = wedding.galleryUrls.filter((url) => this.storage.extractKeyFromUrl(url) !== key);
    if (updatedGallery.length === wedding.galleryUrls.length) {
      throw new NotFoundError('That photo is not in your gallery.');
    }
    await this.prisma.weddingDetails.update({ where: { adminId }, data: { galleryUrls: updatedGallery } });

    try {
      await this.storage.deleteObject(key);
    } catch (err) {
      console.error('Storage delete failed (non-fatal):', err);
    }
  }

  /**
   * Short-lived token for the admin's own "Preview" link. Works on the guest
   * invite site whether or not the wedding is published — unlike the slug,
   * which is guessable and so only resolves once published.
   */
  async createPreviewToken(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { id: true } });
    if (!wedding) throw new NotFoundError('Wedding not found');
    return createPreviewToken(wedding.id);
  }

  async togglePublish(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    return this.prisma.weddingDetails.update({
      where: { adminId },
      data: { isPublished: !wedding.isPublished },
      select: { isPublished: true, weddingSlug: true },
    });
  }

  async deleteCustomPdf(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { customPdfUrl: true } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    if (wedding.customPdfUrl) await this.deleteOldObject(wedding.customPdfUrl);

    await this.prisma.weddingDetails.updateMany({ where: { adminId }, data: { customPdfUrl: null, pdfSource: 'GENERATED' } });
  }

  async deleteMusic(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { musicUrl: true } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    if (wedding.musicUrl) await this.deleteOldObject(wedding.musicUrl);

    await this.prisma.weddingDetails.updateMany({ where: { adminId }, data: { musicUrl: null, musicType: null } });
  }
}

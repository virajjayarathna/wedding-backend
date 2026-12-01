import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors';
import {
import { createPreviewToken } from '../common/preview-token.util';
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
] as const;
export const ALLOWED_PURPOSES = ['cover', 'hero', 'gallery', 'audio', 'logo', 'share'] as const;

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
      throw new BadRequestError('Invalid file type. Allowed: JPEG, PNG, WebP, MP3, OGG');
    }

    const { publicUrl } = await this.storage.uploadFile(
      adminId,
      purpose as UploadPurpose,
      mimeType as AllowedMimeType,
      buffer,
    );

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
      const existing = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { galleryUrls: true } });
      const currentUrls = existing?.galleryUrls || [];
      await this.prisma.weddingDetails.updateMany({
        where: { adminId },
        data: { galleryUrls: [...currentUrls, publicUrl] },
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
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    const updatedGallery = wedding.galleryUrls.filter((url) => !url.includes(rawKey));
    await this.prisma.weddingDetails.update({ where: { adminId }, data: { galleryUrls: updatedGallery } });

    const key = rawKey.startsWith('http') ? (this.storage.extractKeyFromUrl(rawKey) ?? rawKey) : rawKey;
    try {
      await this.storage.deleteObject(key);
    } catch (err) {
      console.error('Storage delete failed (non-fatal):', err);
    }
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

  async deleteMusic(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId }, select: { musicUrl: true } });
    if (!wedding) throw new NotFoundError('Wedding not found');

    if (wedding.musicUrl) await this.deleteOldObject(wedding.musicUrl);

    await this.prisma.weddingDetails.updateMany({ where: { adminId }, data: { musicUrl: null, musicType: null } });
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


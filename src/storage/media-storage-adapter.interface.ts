import { Readable } from 'stream';

export const MEDIA_STORAGE_ADAPTER = Symbol('MEDIA_STORAGE_ADAPTER');

// 'share' = the 1200x630 og:image used for WhatsApp / social link previews.
export type UploadPurpose = 'cover' | 'hero' | 'gallery' | 'audio' | 'logo' | 'share';
export type AllowedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'audio/mpeg'
  | 'audio/mp3'
  | 'audio/ogg';

export interface ObjectStream {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
}

/**
 * One interface over wherever wedding media actually lives. Swapping S3 for
 * another object store later means adding a new class implementing this
 * interface and changing the provider binding in storage.module.ts — never
 * touching the wedding/guest modules that upload and serve media.
 */
export interface MediaStorageAdapter {
  buildPublicUrl(key: string): string;
  extractKeyFromUrl(url: string): string | null;
  uploadFile(
    adminId: string,
    purpose: UploadPurpose,
    mimeType: AllowedMimeType,
    buffer: Buffer,
  ): Promise<{ publicUrl: string; key: string }>;
  getPresignedUploadUrl(
    adminId: string,
    purpose: UploadPurpose,
    mimeType: AllowedMimeType,
  ): Promise<{ uploadUrl: string; publicUrl: string; key: string }>;
  getPresignedReadUrl(key: string): Promise<string>;
  deleteObject(key: string): Promise<void>;
  getObjectStream(key: string): Promise<ObjectStream>;
}

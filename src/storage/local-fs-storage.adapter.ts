import { Injectable } from '@nestjs/common';
import { createReadStream } from 'fs';
import { mkdir, readFile, rm, stat, writeFile } from 'fs/promises';
import { dirname, posix, resolve, sep } from 'path';
import { config } from '../config/env';
import {
  AllowedMimeType,
  MediaStorageAdapter,
  ObjectStream,
  UploadPurpose,
} from './media-storage-adapter.interface';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'application/pdf': 'pdf',
};

/**
 * Dev-only stand-in for S3Storage when AWS credentials aren't available
 * (e.g. account suspended/unpaid). Same key layout and /v1/media/ proxy
 * contract — stores files under LOCAL_STORAGE_DIR on disk instead of S3.
 * Switch back to S3 by setting STORAGE_DRIVER=s3.
 */
@Injectable()
export class LocalFsStorageAdapter implements MediaStorageAdapter {
  private readonly root = resolve(config.localStorage.dir);

  private buildKey(adminId: string, purpose: UploadPurpose, mimeType: string): string {
    const ext = MIME_TO_EXT[mimeType] || 'bin';
    const timestamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    return `assets/weddings/${adminId}/${purpose}/${timestamp}-${rand}.${ext}`;
  }

  private resolveKeyPath(key: string): string {
    const full = resolve(this.root, key);
    if (!full.startsWith(this.root + sep) && full !== this.root) {
      throw new Error('Invalid media key');
    }
    return full;
  }

  buildPublicUrl(key: string): string {
    return `${config.aws.mediaProxyBaseUrl}/v1/media/${key}`;
  }

  extractKeyFromUrl(url: string): string | null {
    try {
      const parsed = new URL(url);
      // posix, not path.normalize: keys are URL paths. On Windows the
      // platform normalize turns "/" into "\", the v1/media/ prefix below
      // never matches, and the proxy URL comes back doubled (and 404s).
      let key = posix.normalize(parsed.pathname.replace(/^\/+/, ''));
      if (key.startsWith('v1/media/')) {
        key = key.substring(9);
      }
      return key;
    } catch {
      return null;
    }
  }

  async uploadFile(adminId: string, purpose: UploadPurpose, mimeType: AllowedMimeType, buffer: Buffer) {
    const key = this.buildKey(adminId, purpose, mimeType);
    const filePath = this.resolveKeyPath(key);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);
    // Content-Type isn't stored by the filesystem — keep it alongside so
    // getObjectStream can report it back accurately.
    await writeFile(`${filePath}.meta.json`, JSON.stringify({ contentType: mimeType }));

    return { publicUrl: this.buildPublicUrl(key), key };
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveKeyPath(key);
    await rm(filePath, { force: true });
    await rm(`${filePath}.meta.json`, { force: true });
  }

  async getObjectStream(key: string): Promise<ObjectStream> {
    const filePath = this.resolveKeyPath(key);
    try {
      const stats = await stat(filePath);
      let contentType: string | undefined;
      try {
        const meta = JSON.parse(await readFile(`${filePath}.meta.json`, 'utf-8'));
        contentType = meta.contentType;
      } catch {
        // no sidecar metadata — fall back to no content type
      }
      return { stream: createReadStream(filePath), contentType, contentLength: stats.size };
    } catch (err: unknown) {
      const nodeErr = err as { code?: string };
      if (nodeErr.code === 'ENOENT') {
        const notFound = new Error('Object not found') as Error & { name: string };
        notFound.name = 'NoSuchKey';
        throw notFound;
      }
      throw err;
    }
  }
}

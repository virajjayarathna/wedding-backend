import { Injectable } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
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
};

@Injectable()
export class S3StorageAdapter implements MediaStorageAdapter {
  // requestChecksumCalculation: 'WHEN_REQUIRED' disables the SDK v3 default
  // behaviour of auto-adding CRC32 checksums to presigned PUT URLs. Without
  // this, the generated URL contains x-amz-checksum-crc32 &
  // x-amz-sdk-checksum-algorithm params that the browser fetch() won't
  // satisfy, causing S3 to reject the upload.
  private readonly client = new S3Client({
    region: config.aws.region,
    credentials: {
      accessKeyId: config.aws.accessKeyId,
      secretAccessKey: config.aws.secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });

  /** Pattern: assets/weddings/{adminId}/{purpose}/{timestamp}-{random}.{ext} */
  private buildKey(adminId: string, purpose: UploadPurpose, mimeType: string): string {
    const ext = MIME_TO_EXT[mimeType] || 'bin';
    const timestamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    return `assets/weddings/${adminId}/${purpose}/${timestamp}-${rand}.${ext}`;
  }

  buildPublicUrl(key: string): string {
    // Routes through the backend /v1/media proxy so images are always
    // accessible regardless of S3 bucket ACL settings. Set AWS_CDN_BASE_URL
    // to a CloudFront/CDN URL to bypass the proxy instead.
    return `${config.aws.mediaProxyBaseUrl}/v1/media/${key}`;
  }

  extractKeyFromUrl(url: string): string | null {
    try {
      const parsed = new URL(url);
      let key = parsed.pathname.replace(/^\//, '');
      if (key.startsWith('v1/media/')) {
        key = key.substring(9); // strip 'v1/media/' prefix
      }
      return key;
    } catch {
      return null;
    }
  }

  async uploadFile(adminId: string, purpose: UploadPurpose, mimeType: AllowedMimeType, buffer: Buffer) {
    const key = this.buildKey(adminId, purpose, mimeType);

    // ACL omitted — bucket has "Object Ownership: Bucket owner enforced",
    // which disables all ACLs. Images are served via the /v1/media/ proxy.
    await this.client.send(
      new PutObjectCommand({
        Bucket: config.aws.s3Bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        CacheControl: 'max-age=31536000',
      }),
    );

    return { publicUrl: this.buildPublicUrl(key), key };
  }

  async getPresignedUploadUrl(adminId: string, purpose: UploadPurpose, mimeType: AllowedMimeType) {
    const key = this.buildKey(adminId, purpose, mimeType);
    const command = new PutObjectCommand({
      Bucket: config.aws.s3Bucket,
      Key: key,
      ContentType: mimeType,
      CacheControl: 'max-age=31536000',
    });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: config.aws.presignedUrlExpires });
    return { uploadUrl, publicUrl: this.buildPublicUrl(key), key };
  }

  async getPresignedReadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: config.aws.s3Bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: 3600 });
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: config.aws.s3Bucket, Key: key }));
  }

  async getObjectStream(key: string): Promise<ObjectStream> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: config.aws.s3Bucket, Key: key }));
    const body = response.Body;
    const stream = body instanceof Readable ? body : (body as unknown as Readable);
    return { stream, contentType: response.ContentType, contentLength: response.ContentLength };
  }
}

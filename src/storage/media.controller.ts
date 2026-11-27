import { Controller, Get, Inject, Logger, Req, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { MEDIA_STORAGE_ADAPTER, MediaStorageAdapter } from './media-storage-adapter.interface';

/**
 * Proxies any object through the backend so guests can view images even
 * if the bucket has "Block Public Access" enabled.
 *
 * Example: /v1/media/assets/weddings/abc/cover/1234-abc.jpg
 */
@ApiTags('media')
@SkipThrottle()
@Controller('media')
export class MediaController {
  private readonly logger = new Logger(MediaController.name);

  constructor(@Inject(MEDIA_STORAGE_ADAPTER) private readonly storage: MediaStorageAdapter) {}

  @Get('*')
  async proxy(@Req() req: Request, @Res() res: Response) {
    // Everything after /v1/media/ is the object key.
    const key = req.params[0]?.replace(/^\/+/, '') ?? '';
    if (!key) {
      res.status(400).json({ success: false, message: 'Missing S3 key' });
      return;
    }

    try {
      const { stream, contentType, contentLength } = await this.storage.getObjectStream(key);

      if (contentType) res.setHeader('Content-Type', contentType);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      // Allow cross-origin image embedding (img tags on admin & client
      // frontends). Helmet sets CORP: same-origin by default — override it
      // here for media.
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

      stream.pipe(res);
    } catch (err: unknown) {
      const awsErr = err as { name?: string };
      if (awsErr.name === 'NoSuchKey' || awsErr.name === 'NotFound') {
        res.status(404).json({ success: false, message: 'Media not found' });
      } else {
        this.logger.error(`Media proxy error for key "${key}": ${err}`);
        res.status(500).json({ success: false, message: 'Failed to load media' });
      }
    }
  }
}

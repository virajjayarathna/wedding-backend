import { Module } from '@nestjs/common';
import { MEDIA_STORAGE_ADAPTER } from './media-storage-adapter.interface';
import { S3StorageAdapter } from './s3-storage.adapter';
import { MediaController } from './media.controller';

@Module({
  controllers: [MediaController],
  providers: [{ provide: MEDIA_STORAGE_ADAPTER, useClass: S3StorageAdapter }],
  exports: [MEDIA_STORAGE_ADAPTER],
})
export class StorageModule {}

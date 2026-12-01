import { Module } from '@nestjs/common';
import { config } from '../config/env';
import { MEDIA_STORAGE_ADAPTER } from './media-storage-adapter.interface';
import { S3StorageAdapter } from './s3-storage.adapter';
import { LocalFsStorageAdapter } from './local-fs-storage.adapter';
import { MediaController } from './media.controller';

@Module({
  controllers: [MediaController],
  providers: [
    {
      provide: MEDIA_STORAGE_ADAPTER,
      useClass: config.storageDriver === 'local' ? LocalFsStorageAdapter : S3StorageAdapter,
    },
  ],
  exports: [MEDIA_STORAGE_ADAPTER],
})
export class StorageModule {}

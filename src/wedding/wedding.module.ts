import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { WeddingService } from './wedding.service';
import { WeddingController } from './wedding.controller';

@Module({
  imports: [StorageModule],
  controllers: [WeddingController],
  providers: [WeddingService],
  exports: [WeddingService],
})
export class WeddingModule {}

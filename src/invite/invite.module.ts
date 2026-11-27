import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { PdfModule } from '../pdf/pdf.module';
import { InviteService } from './invite.service';
import { InviteController } from './invite.controller';

@Module({
  imports: [StorageModule, PdfModule],
  controllers: [InviteController],
  providers: [InviteService],
})
export class InviteModule {}

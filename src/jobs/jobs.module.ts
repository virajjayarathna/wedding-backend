import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminExpiryService } from './admin-expiry.service';

@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [AdminExpiryService],
  exports: [AdminExpiryService],
})
export class JobsModule {}

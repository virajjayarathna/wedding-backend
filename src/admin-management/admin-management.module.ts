import { Module } from '@nestjs/common';
import { AdminManagementService } from './admin-management.service';
import { AdminManagementController } from './admin-management.controller';
import { JobsModule } from '../jobs/jobs.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [JobsModule, EmailModule],
  controllers: [AdminManagementController],
  providers: [AdminManagementService],
})
export class AdminManagementModule {}

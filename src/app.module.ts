import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard } from './common/guards/client-ip-throttler.guard';
import { APP_GUARD } from '@nestjs/core';
import { HealthController } from './health/health.controller';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { AdminManagementModule } from './admin-management/admin-management.module';
import { StorageModule } from './storage/storage.module';
import { WeddingModule } from './wedding/wedding.module';
import { GuestModule } from './guest/guest.module';
import { PdfModule } from './pdf/pdf.module';
import { InviteModule } from './invite/invite.module';
import { JobsModule } from './jobs/jobs.module';

@Module({
  imports: [
    CommonModule,
    AuthModule,
    AdminManagementModule,
    StorageModule,
    WeddingModule,
    GuestModule,
    PdfModule,
    InviteModule,
    JobsModule,
    ThrottlerModule.forRoot([
      {
        // Matches the previous global express-rate-limit: 200 req / 15 min per IP.
        ttl: 15 * 60 * 1000,
        limit: 200,
      },
    ]),
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}

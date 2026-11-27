import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Moves ACTIVE admins whose subscriptionEnd has passed into EXPIRED.
 * Without this, the superadmin dashboard's EXPIRED count reads 0 forever
 * while every actual expiry check happens ad-hoc against subscriptionEnd
 * at request time.
 */
@Injectable()
export class AdminExpiryService implements OnModuleInit {
  private readonly logger = new Logger(AdminExpiryService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    // Non-fatal: a failed startup check shouldn't stop the app from booting.
    await this.runCheck();
  }

  @Interval(CHECK_INTERVAL_MS)
  async runCheck(): Promise<void> {
    try {
      await this.expireLapsedAdmins();
    } catch (err) {
      this.logger.error('run failed', err as Error);
    }
  }

  async expireLapsedAdmins(): Promise<number> {
    const result = await this.prisma.admin.updateMany({
      where: { status: 'ACTIVE', subscriptionEnd: { lt: new Date() } },
      data: { status: 'EXPIRED' },
    });
    if (result.count > 0) {
      this.logger.log(`moved ${result.count} lapsed admin(s) to EXPIRED`);
    }
    return result.count;
  }
}

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { config } from '../config/env';

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Daily sweep that keeps Admin.status consistent with time-based rules that
 * nothing else enforces proactively:
 *  - ACTIVE admins whose subscriptionEnd has passed move to EXPIRED.
 *  - TRIAL admins (created with no subscription dates) get suspended once
 *    config.trial.days has elapsed since signup.
 * AuthService.loginAdmin re-checks both at login time too, so a lapsed
 * account is never usable for up to 24h just because this sweep hasn't run.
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
      this.logger.error('expireLapsedAdmins failed', err as Error);
    }
    try {
      await this.disableLapsedTrials();
    } catch (err) {
      this.logger.error('disableLapsedTrials failed', err as Error);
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

  async disableLapsedTrials(): Promise<number> {
    const cutoff = new Date(Date.now() - config.trial.days * 24 * 60 * 60 * 1000);
    const result = await this.prisma.admin.updateMany({
      where: { status: 'TRIAL', createdAt: { lt: cutoff } },
      data: { status: 'SUSPENDED' },
    });
    if (result.count > 0) {
      this.logger.log(`suspended ${result.count} trial admin(s) past the ${config.trial.days}-day limit`);
    }
    return result.count;
  }
}

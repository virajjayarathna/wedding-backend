import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { config } from '../config/env';

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Daily sweep that keeps Admin.status consistent with time-based rules that
 * nothing else enforces proactively:
 *  - ACTIVE admins whose subscriptionEnd has passed move to EXPIRED.
 *  - EXPIRED admins whose subscriptionEnd was since moved into the future
 *    (a superadmin extended/renewed it) move back to ACTIVE. Only EXPIRED
 *    is auto-reversed this way — SUSPENDED is a deliberate superadmin
 *    action and is never touched here.
 *  - TRIAL admins (created with no subscription dates) get suspended once
 *    config.trial.days has elapsed since signup.
 * AuthService.loginAdmin re-checks the first two at login time too, so a
 * lapsed or renewed account is never stale for up to 24h just because this
 * sweep hasn't run; AdminManagementService.refreshLapsedStatuses does the
 * same before every list/dashboard/get read.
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
      await this.reactivateRenewedAdmins();
    } catch (err) {
      this.logger.error('reactivateRenewedAdmins failed', err as Error);
    }
    try {
      await this.disableLapsedTrials();
    } catch (err) {
      this.logger.error('disableLapsedTrials failed', err as Error);
    }
  }

  async expireLapsedAdmins(): Promise<number> {
    // tokenVersion++ so an admin whose subscription lapses mid-session is
    // logged out on their next request, same as a manual superadmin action.
    const result = await this.prisma.admin.updateMany({
      where: { status: 'ACTIVE', subscriptionEnd: { lt: new Date() } },
      data: { status: 'EXPIRED', tokenVersion: { increment: 1 } },
    });
    if (result.count > 0) {
      this.logger.log(`moved ${result.count} lapsed admin(s) to EXPIRED`);
    }
    return result.count;
  }

  async reactivateRenewedAdmins(): Promise<number> {
    const result = await this.prisma.admin.updateMany({
      where: { status: 'EXPIRED', subscriptionEnd: { gte: new Date() } },
      data: { status: 'ACTIVE' },
    });
    if (result.count > 0) {
      this.logger.log(`moved ${result.count} renewed admin(s) back to ACTIVE`);
    }
    return result.count;
  }

  async disableLapsedTrials(): Promise<number> {
    const cutoff = new Date(Date.now() - config.trial.days * 24 * 60 * 60 * 1000);
    const result = await this.prisma.admin.updateMany({
      where: { status: 'TRIAL', createdAt: { lt: cutoff } },
      data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } },
    });
    if (result.count > 0) {
      this.logger.log(`suspended ${result.count} trial admin(s) past the ${config.trial.days}-day limit`);
    }
    return result.count;
  }
}

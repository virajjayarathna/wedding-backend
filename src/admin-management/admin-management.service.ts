import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { ConflictError } from '../common/errors';
import { CreateAdminDto } from './dto/create-admin.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { SubscriptionDto } from './dto/subscription.dto';
import { AdminExpiryService } from '../jobs/admin-expiry.service';
import { EmailService } from '../email/email.service';

export interface ListAdminsQuery {
  page: number;
  limit: number;
  status?: string;
  search?: string;
}

@Injectable()
export class AdminManagementService {
  private readonly logger = new Logger(AdminManagementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly adminExpiryService: AdminExpiryService,
    private readonly emailService: EmailService,
  ) {}

  /**
   * The daily AdminExpiryService sweep keeps status accurate within 24h,
   * but the superadmin panel should never show a stale ACTIVE/TRIAL for an
   * admin that has clearly lapsed — so every read path re-runs the same
   * checks first. Failures here are logged and swallowed: a transient DB
   * hiccup on this housekeeping step shouldn't block the panel from loading.
   */
  private async refreshLapsedStatuses(): Promise<void> {
    try {
      await this.adminExpiryService.expireLapsedAdmins();
      await this.adminExpiryService.reactivateRenewedAdmins();
      await this.adminExpiryService.disableLapsedTrials();
    } catch (err) {
      this.logger.error('refreshLapsedStatuses failed', err as Error);
    }
  }

  async getDashboard() {
    await this.refreshLapsedStatuses();
    const [totalAdmins, activeAdmins, totalGuests] = await Promise.all([
      this.prisma.admin.count(),
      this.prisma.admin.count({ where: { status: 'ACTIVE' } }),
      this.prisma.guest.count(),
    ]);
    const expiredAdmins = await this.prisma.admin.count({ where: { status: 'EXPIRED' } });
    const suspendedAdmins = await this.prisma.admin.count({ where: { status: 'SUSPENDED' } });

    return { totalAdmins, activeAdmins, expiredAdmins, suspendedAdmins, totalGuests };
  }

  async listAdmins({ page, limit, status, search }: ListAdminsQuery) {
    await this.refreshLapsedStatuses();
    const where = {
      ...(status && { status: status as any }),
      ...(search && {
        OR: [
          { email: { contains: search, mode: 'insensitive' as const } },
          { displayName: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [admins, total] = await Promise.all([
      this.prisma.admin.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          displayName: true,
          phone: true,
          status: true,
          ceremonyType: true,
          subscriptionStart: true,
          subscriptionEnd: true,
          createdAt: true,
          wedding: { select: { weddingSlug: true, brideName: true, groomName: true, isPublished: true } },
        },
      }),
      this.prisma.admin.count({ where }),
    ]);

    return { admins, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async createAdmin(body: CreateAdminDto) {
    const existing = await this.prisma.admin.findUnique({ where: { email: body.email } });
    if (existing) throw new ConflictError('An admin with this email already exists');

    const passwordHash = await bcrypt.hash(body.temporaryPassword, 12);
    const hasSubscriptionDates = Boolean(body.subscriptionStart && body.subscriptionEnd);

    const admin = await this.prisma.admin.create({
      data: {
        email: body.email,
        displayName: body.displayName,
        phone: body.phone,
        passwordHash,
        passwordSetAt: new Date(),
        isTemporaryPassword: true,
        mustChangePassword: true,
        ceremonyType: body.ceremonyType ?? 'WEDDING',
        status: hasSubscriptionDates ? 'ACTIVE' : 'TRIAL',
        subscriptionStart: body.subscriptionStart ? new Date(body.subscriptionStart) : null,
        subscriptionEnd: body.subscriptionEnd ? new Date(body.subscriptionEnd) : null,
      },
      select: { id: true, email: true, displayName: true, phone: true, status: true, ceremonyType: true, subscriptionEnd: true, createdAt: true },
    });

    // Best-effort: a down mail provider shouldn't fail account creation —
    // the superadmin can still hand over the password manually.
    this.emailService
      .sendAdminWelcomeEmail({
        email: admin.email,
        displayName: admin.displayName,
        temporaryPassword: body.temporaryPassword,
        phone: admin.phone,
        ceremonyType: admin.ceremonyType,
        status: admin.status,
        subscriptionEnd: admin.subscriptionEnd,
      })
      .catch((err) => this.logger.error(`welcome email failed for ${admin.email}`, err as Error));

    return admin;
  }

  async getAdmin(id: string) {
    await this.refreshLapsedStatuses();
    // Explicit select, never `include`: include returns every scalar column,
    // which would ship passwordHash / tokenVersion to the browser.
    return this.prisma.admin.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        email: true,
        displayName: true,
        phone: true,
        status: true,
        ceremonyType: true,
        subscriptionStart: true,
        subscriptionEnd: true,
        createdAt: true,
        updatedAt: true,
        wedding: {
          select: {
            id: true,
            weddingSlug: true,
            brideName: true,
            groomName: true,
            weddingDate: true,
            isPublished: true,
            _count: { select: { guests: true } },
          },
        },
      },
    });
  }

  async updateAdmin(id: string, body: UpdateAdminDto) {
    return this.prisma.admin.update({
      where: { id },
      data: body,
      select: { id: true, email: true, displayName: true, phone: true, status: true, ceremonyType: true, updatedAt: true },
    });
  }

  async deleteAdmin(id: string) {
    await this.prisma.admin.findUniqueOrThrow({ where: { id } });
    await this.prisma.admin.delete({ where: { id } });
  }

  async updateSubscription(id: string, body: SubscriptionDto) {
    // Suspending/expiring an admin should log them out immediately rather
    // than leave their existing JWT valid for up to its remaining 7 days —
    // bump tokenVersion so JwtAuthGuard rejects it on their very next request.
    const revokesSessions = body.status === 'SUSPENDED' || body.status === 'EXPIRED';
    return this.prisma.admin.update({
      where: { id },
      data: {
        ...(body.status && { status: body.status }),
        ...(body.subscriptionStart !== undefined && {
          subscriptionStart: body.subscriptionStart ? new Date(body.subscriptionStart) : null,
        }),
        ...(body.subscriptionEnd !== undefined && {
          subscriptionEnd: body.subscriptionEnd ? new Date(body.subscriptionEnd) : null,
        }),
        ...(revokesSessions && { tokenVersion: { increment: 1 } }),
      },
      select: { id: true, email: true, status: true, subscriptionStart: true, subscriptionEnd: true },
    });
  }

  async resetAdminPassword(id: string, newPassword: string) {
    const passwordHash = await bcrypt.hash(newPassword, 12);
    // A reset password is temporary again, subject to the same expiry
    // window as a brand-new account — see AuthService.loginAdmin. Also bump
    // tokenVersion: a password reset should kill any session issued under
    // the old password, not just block future logins with it.
    await this.prisma.admin.update({
      where: { id },
      data: {
        passwordHash,
        passwordSetAt: new Date(),
        isTemporaryPassword: true,
        mustChangePassword: true,
        tokenVersion: { increment: 1 },
      },
    });
  }

  /** Immediately invalidates every session this admin is currently logged into, without changing status. */
  async forceLogout(id: string) {
    await this.prisma.admin.findUniqueOrThrow({ where: { id } });
    await this.prisma.admin.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });
  }
}

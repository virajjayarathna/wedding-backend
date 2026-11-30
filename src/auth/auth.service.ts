import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { NotFoundError, UnauthorizedError, ForbiddenError } from '../common/errors';
import { UserRole } from '../common/guards/jwt-auth.guard';
import { normalizeEmail } from '../common/email.util';
import { config } from '../config/env';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private signToken(id: string, email: string, role: UserRole, tokenVersion?: number): string {
    return this.jwtService.sign({ id, email, role, ...(tokenVersion !== undefined && { tokenVersion }) });
  }

  async loginSuperAdmin(email: string, password: string) {
    const admin = await this.prisma.superAdmin.findUnique({ where: { email: normalizeEmail(email) } });
    if (!admin) throw new UnauthorizedError('Email not found');

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedError('Password incorrect');

    const token = this.signToken(admin.id, admin.email, 'SUPER_ADMIN');
    return { token, user: { id: admin.id, email: admin.email, role: 'SUPER_ADMIN' as const } };
  }

  async loginAdmin(email: string, password: string) {
    const admin = await this.prisma.admin.findUnique({ where: { email: normalizeEmail(email) } });
    if (!admin) throw new UnauthorizedError('Email not found');
    if (admin.status === 'SUSPENDED') throw new ForbiddenError('Account suspended. Contact support.');

    // Lazily catch a subscription that lapsed or was renewed since the last
    // daily sweep (AdminExpiryService), so login is never stale by up to
    // 24h in either direction.
    const now = new Date();
    const hasLapsed = admin.subscriptionEnd !== null && admin.subscriptionEnd < now;
    const wasRenewed = admin.status === 'EXPIRED' && admin.subscriptionEnd !== null && admin.subscriptionEnd >= now;

    if (wasRenewed) {
      await this.prisma.admin.update({ where: { id: admin.id }, data: { status: 'ACTIVE' } });
      admin.status = 'ACTIVE';
    } else if (admin.status === 'EXPIRED' || hasLapsed) {
      if (admin.status !== 'EXPIRED') {
        await this.prisma.admin.update({ where: { id: admin.id }, data: { status: 'EXPIRED' } });
      }
      throw new ForbiddenError('Subscription has expired. Contact your administrator to renew.');
    }

    if (admin.isTemporaryPassword) {
      const expiryMs = config.tempPassword.expiryMinutes * 60 * 1000;
      if (Date.now() - admin.passwordSetAt.getTime() > expiryMs) {
        throw new ForbiddenError('Temporary password has expired. Ask your administrator to reset it.');
      }
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedError('Password incorrect');

    if (admin.isTemporaryPassword) {
      await this.prisma.admin.update({ where: { id: admin.id }, data: { isTemporaryPassword: false } });
    }

    const token = this.signToken(admin.id, admin.email, 'ADMIN', admin.tokenVersion);
    return {
      token,
      user: {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        role: 'ADMIN' as const,
        status: admin.status,
        subscriptionEnd: admin.subscriptionEnd,
        mustChangePassword: admin.mustChangePassword,
      },
    };
  }

  async getAdminMe(adminId: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        displayName: true,
        phone: true,
        status: true,
        subscriptionStart: true,
        subscriptionEnd: true,
        createdAt: true,
        mustChangePassword: true,
      },
    });
    if (!admin) throw new NotFoundError('Admin not found');
    return admin;
  }

  async changeAdminPassword(adminId: string, currentPassword: string, newPassword: string) {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new NotFoundError('Admin not found');

    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) throw new UnauthorizedError('Current password is incorrect');

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { passwordHash, passwordSetAt: new Date(), isTemporaryPassword: false, mustChangePassword: false },
    });
  }
}

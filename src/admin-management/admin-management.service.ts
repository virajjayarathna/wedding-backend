import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { ConflictError } from '../common/errors';
import { CreateAdminDto } from './dto/create-admin.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { SubscriptionDto } from './dto/subscription.dto';

export interface ListAdminsQuery {
  page: number;
  limit: number;
  status?: string;
  search?: string;
}

@Injectable()
export class AdminManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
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

    return this.prisma.admin.create({
      data: {
        email: body.email,
        displayName: body.displayName,
        phone: body.phone,
        passwordHash,
        passwordSetAt: new Date(),
        isTemporaryPassword: true,
        ceremonyType: body.ceremonyType ?? 'WEDDING',
        status: hasSubscriptionDates ? 'ACTIVE' : 'TRIAL',
        subscriptionStart: body.subscriptionStart ? new Date(body.subscriptionStart) : null,
        subscriptionEnd: body.subscriptionEnd ? new Date(body.subscriptionEnd) : null,
      },
      select: { id: true, email: true, displayName: true, status: true, ceremonyType: true, subscriptionEnd: true, createdAt: true },
    });
  }

  async getAdmin(id: string) {
    return this.prisma.admin.findUniqueOrThrow({
      where: { id },
      include: {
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
      },
      select: { id: true, email: true, status: true, subscriptionStart: true, subscriptionEnd: true },
    });
  }

  async resetAdminPassword(id: string, newPassword: string) {
    const passwordHash = await bcrypt.hash(newPassword, 12);
    // A reset password is temporary again, subject to the same expiry
    // window as a brand-new account — see AuthService.loginAdmin.
    await this.prisma.admin.update({
      where: { id },
      data: { passwordHash, passwordSetAt: new Date(), isTemporaryPassword: true },
    });
  }
}

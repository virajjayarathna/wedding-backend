import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { NotFoundError, UnauthorizedError, ForbiddenError } from '../common/errors';
import { UserRole } from '../common/guards/jwt-auth.guard';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private signToken(id: string, email: string, role: UserRole): string {
    return this.jwtService.sign({ id, email, role });
  }

  async loginSuperAdmin(email: string, password: string) {
    const admin = await this.prisma.superAdmin.findUnique({ where: { email } });
    if (!admin) throw new UnauthorizedError('Email not found');

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedError('Password incorrect');

    const token = this.signToken(admin.id, admin.email, 'SUPER_ADMIN');
    return { token, user: { id: admin.id, email: admin.email, role: 'SUPER_ADMIN' as const } };
  }

  async loginAdmin(email: string, password: string) {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin) throw new UnauthorizedError('Email not found');
    if (admin.status === 'SUSPENDED') throw new ForbiddenError('Account suspended. Contact support.');

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedError('Password incorrect');

    const token = this.signToken(admin.id, admin.email, 'ADMIN');
    return {
      token,
      user: {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        role: 'ADMIN' as const,
        status: admin.status,
        subscriptionEnd: admin.subscriptionEnd,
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
      },
    });
    if (!admin) throw new NotFoundError('Admin not found');
    return admin;
  }
}

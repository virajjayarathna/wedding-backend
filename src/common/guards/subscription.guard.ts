import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ForbiddenError, UnauthorizedError } from '../errors';
import { AuthenticatedRequest } from './authenticated-request.interface';

/**
 * Checks that the authenticated Admin's subscription is currently active.
 * Must run after JwtAuthGuard + RolesGuard(['ADMIN']).
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || request.user.role !== 'ADMIN') return true;

    const admin = await this.prisma.admin.findUnique({
      where: { id: request.user.id },
      select: { status: true, subscriptionEnd: true },
    });

    if (!admin) throw new UnauthorizedError('Admin account not found');
    if (admin.status === 'SUSPENDED') {
      throw new ForbiddenError('Your account has been suspended. Please contact support.');
    }
    if (admin.status === 'EXPIRED' || (admin.subscriptionEnd && admin.subscriptionEnd < new Date())) {
      throw new ForbiddenError('Your subscription has expired. Please contact support.');
    }
    return true;
  }
}

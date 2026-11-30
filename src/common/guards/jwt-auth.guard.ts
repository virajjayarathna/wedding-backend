import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../prisma.service';
import { UnauthorizedError } from '../errors';

export type UserRole = 'SUPER_ADMIN' | 'ADMIN';

export interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
  // Only set for ADMIN tokens — see tokenVersion on the Admin model.
  tokenVersion?: number;
  iat?: number;
  exp?: number;
}

/**
 * Validates the Bearer JWT from the Authorization header and attaches the
 * decoded payload to req.user. Combine with RolesGuard + @Roles(...) to
 * also restrict by role.
 *
 * For ADMIN tokens this also re-checks tokenVersion against the DB on every
 * request, so a superadmin suspending/resetting/force-logging-out an admin
 * invalidates that admin's existing tokens immediately instead of waiting
 * for their 7-day JWT to expire naturally.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }

    const token = authHeader.slice('Bearer '.length);
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }

    if (payload.role === 'ADMIN') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: payload.id },
        select: { tokenVersion: true },
      });
      // A token signed before this column existed carries no tokenVersion
      // claim — treat that as version 0, matching the column's default.
      if (!admin || admin.tokenVersion !== (payload.tokenVersion ?? 0)) {
        throw new UnauthorizedError('Session has been revoked. Please log in again.');
      }
    }

    request.user = payload;
    return true;
  }
}

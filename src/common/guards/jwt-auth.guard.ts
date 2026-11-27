import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { UnauthorizedError } from '../errors';

export type UserRole = 'SUPER_ADMIN' | 'ADMIN';

export interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

/**
 * Validates the Bearer JWT from the Authorization header and attaches the
 * decoded payload to req.user. Combine with RolesGuard + @Roles(...) to
 * also restrict by role.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }

    const token = authHeader.slice('Bearer '.length);
    try {
      request.user = this.jwtService.verify<JwtPayload>(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return true;
  }
}

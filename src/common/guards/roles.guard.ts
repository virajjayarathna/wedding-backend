import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ForbiddenError } from '../errors';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { JwtPayload, UserRole } from './jwt-auth.guard';

/** Must run after JwtAuthGuard — reads req.user set there. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    if (!request.user || !roles.includes(request.user.role)) {
      throw new ForbiddenError('Insufficient permissions');
    }
    return true;
  }
}

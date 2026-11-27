import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../guards/jwt-auth.guard';

export const ROLES_KEY = 'roles';

/** Use after @UseGuards(JwtAuthGuard, RolesGuard) to restrict a route to specific roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

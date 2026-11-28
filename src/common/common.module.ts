import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ZodValidationPipe } from 'nestjs-zod';
import { config } from '../config/env';
import { PrismaService } from './prisma.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { SubscriptionGuard } from './guards/subscription.guard';
import { DomainErrorFilter } from './domain-error.filter';
import { PrismaErrorFilter } from './prisma-error.filter';
import { AllExceptionsFilter } from './all-exceptions.filter';

/**
 * Global infra shared by every feature module: Prisma access, JWT
 * verification, role/subscription guards, request validation, and the
 * exception filters that turn thrown errors into HTTP responses.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: config.jwt.secret,
      signOptions: { expiresIn: config.jwt.expiresIn },
    }),
  ],
  providers: [
    PrismaService,
    JwtAuthGuard,
    RolesGuard,
    SubscriptionGuard,
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Nest resolves multiple APP_FILTER providers in REVERSE registration
    // order (last provider here runs first), so the generic catch-all must
    // be listed first and the most specific filters last — otherwise
    // AllExceptionsFilter's bare @Catch() swallows every DomainError /
    // Prisma error before DomainErrorFilter/PrismaErrorFilter ever run,
    // turning every ForbiddenError/ConflictError/etc. into a bare 500.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_FILTER, useClass: PrismaErrorFilter },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
  exports: [PrismaService, JwtModule, JwtAuthGuard, RolesGuard, SubscriptionGuard],
})
export class CommonModule {}

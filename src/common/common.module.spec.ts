import { APP_FILTER } from '@nestjs/core';
import { CommonModule } from './common.module';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { PrismaErrorFilter } from './prisma-error.filter';
import { DomainErrorFilter } from './domain-error.filter';

describe('CommonModule exception filter order', () => {
  // Nest resolves multiple APP_FILTER providers in REVERSE registration
  // order, so the generic catch-all (AllExceptionsFilter) must be listed
  // BEFORE the specific ones (PrismaErrorFilter, DomainErrorFilter) or it
  // swallows every domain/Prisma error as a bare 500. See common.module.ts.
  it('registers AllExceptionsFilter before the specific filters', () => {
    const providers = (
      Reflect.getMetadata('providers', CommonModule) as Array<{ provide: unknown; useClass: unknown }>
    ).filter((p) => p && typeof p === 'object' && p.provide === APP_FILTER);

    const order = providers.map((p) => p.useClass);
    expect(order.indexOf(AllExceptionsFilter)).toBeLessThan(order.indexOf(PrismaErrorFilter));
    expect(order.indexOf(AllExceptionsFilter)).toBeLessThan(order.indexOf(DomainErrorFilter));
  });
});

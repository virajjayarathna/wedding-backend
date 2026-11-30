import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { withSubscriptionRangeCheck } from '../../common/date-range.util';

const baseSubscriptionSchema = z.object({
  status: z.enum(['PENDING', 'TRIAL', 'ACTIVE', 'SUSPENDED', 'EXPIRED']).optional(),
  subscriptionStart: z.string().datetime({ offset: true }).nullable().optional(),
  subscriptionEnd: z.string().datetime({ offset: true }).nullable().optional(),
});

export const subscriptionSchema = withSubscriptionRangeCheck(baseSubscriptionSchema);

export class SubscriptionDto extends createZodDto(subscriptionSchema) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const subscriptionSchema = z.object({
  status: z.enum(['PENDING', 'TRIAL', 'ACTIVE', 'SUSPENDED', 'EXPIRED']).optional(),
  subscriptionStart: z.string().datetime({ offset: true }).nullable().optional(),
  subscriptionEnd: z.string().datetime({ offset: true }).nullable().optional(),
});

export class SubscriptionDto extends createZodDto(subscriptionSchema) {}

import { z } from 'zod';

/**
 * Attaches a "subscriptionEnd must not be before subscriptionStart" check to
 * a zod object schema that has both fields as optional ISO datetime strings.
 * Shared by CreateAdminDto and SubscriptionDto so the rule can't drift
 * between "create" and "edit".
 */
export function withSubscriptionRangeCheck<T extends z.ZodObject<any>>(schema: T) {
  return schema.superRefine((value, ctx) => {
    const start = (value as { subscriptionStart?: string | null }).subscriptionStart;
    const end = (value as { subscriptionEnd?: string | null }).subscriptionEnd;
    if (!start || !end) return;
    if (new Date(end) < new Date(start)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Subscription end date cannot be before the start date.',
        path: ['subscriptionEnd'],
      });
    }
  });
}

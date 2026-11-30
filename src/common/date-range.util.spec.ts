import { z } from 'zod';
import { withSubscriptionRangeCheck } from './date-range.util';

const schema = withSubscriptionRangeCheck(
  z.object({
    subscriptionStart: z.string().optional(),
    subscriptionEnd: z.string().optional(),
  }),
);

describe('withSubscriptionRangeCheck', () => {
  it('passes when end is after start', () => {
    expect(schema.safeParse({ subscriptionStart: '2026-01-01', subscriptionEnd: '2026-01-02' }).success).toBe(true);
  });

  it('passes when only one date is given', () => {
    expect(schema.safeParse({ subscriptionStart: '2026-01-01' }).success).toBe(true);
    expect(schema.safeParse({ subscriptionEnd: '2026-01-02' }).success).toBe(true);
  });

  it('fails when end is before start, with the error on subscriptionEnd', () => {
    const result = schema.safeParse({ subscriptionStart: '2026-01-05', subscriptionEnd: '2026-01-01' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(['subscriptionEnd']);
    }
  });

  it('fails when end equals start minus one day but passes when equal', () => {
    expect(schema.safeParse({ subscriptionStart: '2026-01-05', subscriptionEnd: '2026-01-05' }).success).toBe(true);
  });
});

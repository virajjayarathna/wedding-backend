import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { normalizeEmail, isSimpleEmail } from '../../common/email.util';
import { validatePhoneE164 } from '../../common/phone.util';

export const createAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .transform(normalizeEmail)
    .refine(isSimpleEmail, { message: 'Enter a valid email using only letters, numbers and . _ % + - characters.' }),
  displayName: z.string().min(2),
  phone: z
    .string()
    .trim()
    .optional()
    .superRefine((value, ctx) => {
      if (!value) return;
      const result = validatePhoneE164(value);
      if (!result.valid) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: result.error });
      }
    }),
  temporaryPassword: z.string().min(8),
  ceremonyType: z.enum(['WEDDING', 'HOME_COMING']).optional(),
  subscriptionStart: z.string().datetime({ offset: true }).optional(),
  subscriptionEnd: z.string().datetime({ offset: true }).optional(),
});

export class CreateAdminDto extends createZodDto(createAdminSchema) {}

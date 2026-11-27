import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(8),
});

export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}

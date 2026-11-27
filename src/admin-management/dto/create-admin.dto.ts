import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createAdminSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2),
  phone: z.string().optional(),
  temporaryPassword: z.string().min(8),
  ceremonyType: z.enum(['WEDDING', 'HOME_COMING']).optional(),
  subscriptionStart: z.string().datetime({ offset: true }).optional(),
  subscriptionEnd: z.string().datetime({ offset: true }).optional(),
});

export class CreateAdminDto extends createZodDto(createAdminSchema) {}

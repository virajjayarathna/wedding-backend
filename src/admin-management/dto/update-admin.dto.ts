import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const updateAdminSchema = z.object({
  email: z.string().email().optional(),
  displayName: z.string().min(2).optional(),
  phone: z.string().optional(),
  ceremonyType: z.enum(['WEDDING', 'HOME_COMING']).optional(),
});

export class UpdateAdminDto extends createZodDto(updateAdminSchema) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const rsvpSchema = z.object({
  rsvpStatus: z.enum(['ATTENDING', 'DECLINING', 'MAYBE']),
  attendingCount: z.number().int().min(1).optional(),
  dietaryNotes: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

export class RsvpDto extends createZodDto(rsvpSchema) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const guestSchema = z.object({
  title: z.string().min(1).max(50),
  isFamily: z.boolean().optional().default(false),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  maxAttendants: z.number().int().min(1).max(20).default(1),
  sent: z.boolean().optional().default(false),
  // Optional references into WeddingDetails.rsvpContacts — neither is mandatory
  firstRsvpContactId: z.string().min(1).optional().nullable(),
  secondRsvpContactId: z.string().min(1).optional().nullable(),
  // Manual RSVP override — only meaningful on update (create always starts PENDING).
  rsvpStatus: z.enum(['PENDING', 'ATTENDING', 'DECLINING', 'MAYBE']).optional(),
  attendingCount: z.number().int().min(1).optional(),
  dietaryNotes: z.string().max(500).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const guestUpdateSchema = guestSchema.partial();

export class CreateGuestDto extends createZodDto(guestSchema) {}
export class UpdateGuestDto extends createZodDto(guestUpdateSchema) {}

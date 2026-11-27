import { z } from 'zod';
import { guestSchema } from './guest.dto';

// A discriminated union can't become a class-based nestjs-zod DTO (the base
// constructor's return type has no statically-known members), so this is
// applied route-side via `@Body(new ZodValidationPipe(bulkGuestsSchema))`
// instead of `extends createZodDto(...)`.
export const bulkGuestsSchema = z.union([
  z.object({ guests: z.array(guestSchema).min(1).max(500) }),
  z.object({ csv: z.string().min(1) }),
]);

export type BulkGuestsDto = z.infer<typeof bulkGuestsSchema>;

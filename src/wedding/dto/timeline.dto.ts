import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const timelineSchema = z.array(
  z.object({
    time: z.string(),
    title: z.string(),
    description: z.string().optional(),
    icon: z.string().optional(),
  }),
);

export class TimelineDto extends createZodDto(z.object({ timeline: timelineSchema })) {}

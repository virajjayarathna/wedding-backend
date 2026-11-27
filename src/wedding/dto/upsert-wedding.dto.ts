import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Theme values end up inside a generated <style> block on the invite page, so
 * they are validated at the edge rather than sanitised later: a strict
 * 6-digit hex, and font families restricted to the ones the client actually
 * loads from Google Fonts. Anything else is a 400 rather than a silent
 * fallback, so a broken admin build surfaces immediately instead of quietly
 * ignoring saves.
 */
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a 6-digit hex colour, e.g. #C9A227');

const HEADING_FONTS = ['Playfair Display', 'Cormorant Garamond', 'Lora', 'Cinzel', 'Montserrat'] as const;
const BODY_FONTS = ['Montserrat', 'Inter', 'Lora', 'Cormorant Garamond'] as const;

export const upsertWeddingSchema = z.object({
  brideName: z.string().min(1),
  groomName: z.string().min(1),
  weddingDate: z.string().datetime({ offset: true }),
  weddingSlug: z
    .string()
    .min(2)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens only'),
  loveStory: z.string().optional(),
  coverPhotoUrl: z.string().optional().nullable(),
  heroPhotoUrl: z.string().optional().nullable(),
  sharePreviewUrl: z.string().optional().nullable(),
  galleryUrls: z.array(z.string()).optional(),
  venueName: z.string().optional(),
  venueAddress: z.string().optional(),
  venueMapsUrl: z.string().optional().nullable(),
  bridePhone: z.string().optional(),
  groomPhone: z.string().optional(),
  brideFatherName: z.string().optional().nullable(),
  brideFatherPhone: z.string().optional().nullable(),
  groomFatherName: z.string().optional().nullable(),
  groomFatherPhone: z.string().optional().nullable(),
  musicUrl: z.string().optional().nullable(),
  musicType: z.enum(['SPOTIFY', 'UPLOAD']).optional().nullable(),
  // ── Theme ──────────────────────────────────────────────────────────────
  // The client serialises these into a <style> block, so colours are pinned
  // to a strict 6-digit hex and fonts to the families layout.tsx actually
  // loads. Nullable = "clear this override and fall back to the preset".
  themePreset: z.string().max(40).optional().nullable(),
  primaryColor: hexColor.optional().nullable(),
  accentColor: hexColor.optional().nullable(),
  bgColor: hexColor.optional().nullable(),
  surfaceColor: hexColor.optional().nullable(),
  cardColor: hexColor.optional().nullable(),
  textColor: hexColor.optional().nullable(),
  mutedColor: hexColor.optional().nullable(),
  fontFamily: z.enum(HEADING_FONTS).optional().nullable(),
  bodyFont: z.enum(BODY_FONTS).optional().nullable(),
  pdfLogoUrl: z.string().optional().nullable(),
  pdfFont: z.string().optional(),
  pdfWeddingDay: z.string().optional(),
  pdfStartTime: z.string().optional(),
  pdfEndTime: z.string().optional(),
  pdfCeremonyName: z.string().optional(),
  pdfCeremonyTime: z.string().optional(),
  rsvpDeadline: z.string().datetime({ offset: true }).optional().nullable(),
  rsvpContacts: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        phone: z.string().min(1),
      }),
    )
    .max(8, 'You can add up to 8 RSVP contacts.')
    .optional(),
});

export class UpsertWeddingDto extends createZodDto(upsertWeddingSchema) {}

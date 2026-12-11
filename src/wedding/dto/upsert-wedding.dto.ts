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

/**
 * URLs that the guest invite page renders as a link or media source. An
 * unvalidated string here becomes a stored XSS on every guest's phone the
 * moment it is a `javascript:` URL in an <a href>. Empty string (what the
 * admin form sends for a cleared field) is normalised to null.
 */
const emptyToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value);
const urlWithProtocols = (protocols: readonly string[], message: string) =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(2048)
      .refine((value) => {
        try {
          return protocols.includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }, message)
      .nullable()
      .optional(),
  );
const httpsUrl = urlWithProtocols(['https:'], 'Must be an https:// link');
const httpUrl = urlWithProtocols(['https:', 'http:'], 'Must be an http(s):// link');

const HEADING_FONTS = ['Playfair Display', 'Cormorant Garamond', 'Lora', 'Cinzel', 'Montserrat'] as const;
const BODY_FONTS = ['Montserrat', 'Inter', 'Lora', 'Cormorant Garamond'] as const;
export const WELCOME_TEMPLATES = ['envelope', 'garden', 'heirloom', 'pavilion', 'crimson', 'lantern', 'snowglobe'] as const;

export const upsertWeddingSchema = z.object({
  brideName: z.string().min(1),
  groomName: z.string().min(1),
  weddingDate: z
    .string()
    .datetime({ offset: true })
    .refine((value) => {
      const time = Date.parse(value);
      // The editor sends midnight in the admin's own time zone. Today's local
      // midnight is always less than 24h ago, yesterday's always more, so
      // this cutoff means "today or later" in every time zone without
      // knowing which one the admin is in.
      return Number.isNaN(time) || time > Date.now() - 24 * 60 * 60 * 1000;
    }, "Wedding date can't be in the past. Please choose today or a later date."),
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
  venueMapsUrl: httpsUrl,
  brideFatherName: z.string().optional().nullable(),
  groomFatherName: z.string().optional().nullable(),
  // Guest-facing dress code. Colours are strict hex: the guest app renders
  // them as swatch backgrounds.
  dressCode: z.string().trim().max(80).optional().nullable(),
  dressCodeNote: z.string().trim().max(300).optional().nullable(),
  dressCodeColors: z.array(hexColor).max(8, 'Up to 8 dress code colours.').optional(),
  musicUrl: httpUrl,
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
  // Guest opening screen. Must match WELCOME_TEMPLATES in the guest app
  // (wedding-client-frontend/src/domain/welcome-template.ts). Null = default.
  welcomeTemplate: z.enum(WELCOME_TEMPLATES).optional().nullable(),
  customPdfUrl: z.string().optional().nullable(),
  pdfSource: z.enum(['GENERATED', 'CUSTOM']).optional(),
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

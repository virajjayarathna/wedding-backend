import { upsertWeddingSchema } from './upsert-wedding.dto';

const DAY_MS = 24 * 60 * 60 * 1000;

const base = {
  brideName: 'Ruwanthi',
  groomName: 'Kasun',
  // Relative to now: past wedding dates are rejected, so a fixed date would
  // turn this whole suite red the day it passes.
  weddingDate: new Date(Date.now() + 365 * DAY_MS).toISOString(),
  weddingSlug: 'ruwanthi-kasun',
};

describe('upsertWeddingSchema URL fields', () => {
  it('rejects a javascript: venueMapsUrl', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, venueMapsUrl: 'javascript:alert(document.cookie)' });
    expect(result.success).toBe(false);
  });

  it('rejects a plain http venueMapsUrl', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, venueMapsUrl: 'http://maps.google.com/?q=x' });
    expect(result.success).toBe(false);
  });

  it('accepts an https venueMapsUrl', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, venueMapsUrl: 'https://maps.app.goo.gl/abc123' });
    expect(result.success).toBe(true);
  });

  it('normalises an empty venueMapsUrl to null', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, venueMapsUrl: '  ' });
    expect(result.success && result.data.venueMapsUrl).toBeNull();
  });

  it('rejects a data: musicUrl and accepts http(s)', () => {
    expect(upsertWeddingSchema.safeParse({ ...base, musicUrl: 'data:text/html,<script>1</script>' }).success).toBe(false);
    expect(upsertWeddingSchema.safeParse({ ...base, musicUrl: 'http://localhost:4000/v1/media/a.mp3' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, musicUrl: 'https://open.spotify.com/track/abc' }).success).toBe(true);
  });
});

describe('upsertWeddingSchema weddingDate', () => {
  const PAST_MESSAGE = "Wedding date can't be in the past. Please choose today or a later date.";

  it('rejects a past date with a message that says so', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, weddingDate: new Date(Date.now() - 3 * DAY_MS).toISOString() });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(PAST_MESSAGE);
  });

  it("accepts today's local midnight from any time zone (sent as an offset datetime)", () => {
    // Midnight today somewhere east of UTC is up to 14h before now — still today there.
    const result = upsertWeddingSchema.safeParse({ ...base, weddingDate: new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString() });
    expect(result.success).toBe(true);
  });

  it('rejects a malformed date without also claiming it is in the past', () => {
    const result = upsertWeddingSchema.safeParse({ ...base, weddingDate: 'not-a-date' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).not.toContain(PAST_MESSAGE);
  });
});

describe('upsertWeddingSchema dress code', () => {
  it('accepts a title, note and hex colours', () => {
    const result = upsertWeddingSchema.safeParse({
      ...base,
      dressCode: 'Traditional or formal attire',
      dressCodeNote: 'Ivory, pearl, champagne or soft gold.',
      dressCodeColors: ['#F7F3EA', '#C9A227'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects colours that are not 6-digit hex, and more than 8', () => {
    expect(upsertWeddingSchema.safeParse({ ...base, dressCodeColors: ['red'] }).success).toBe(false);
    expect(upsertWeddingSchema.safeParse({ ...base, dressCodeColors: ['url(x)'] }).success).toBe(false);
    expect(upsertWeddingSchema.safeParse({ ...base, dressCodeColors: Array(9).fill('#FFFFFF') }).success).toBe(false);
  });

  it('caps the title length', () => {
    expect(upsertWeddingSchema.safeParse({ ...base, dressCode: 'x'.repeat(81) }).success).toBe(false);
  });
});

describe('upsertWeddingSchema welcomeTemplate', () => {
  it('accepts the known opening templates and null', () => {
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'envelope' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'garden' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'heirloom' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'pavilion' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'crimson' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'lantern' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'snowglobe' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'enchanted' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'silk' }).success).toBe(true);
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: null }).success).toBe(true);
  });

  it('rejects an unknown template', () => {
    expect(upsertWeddingSchema.safeParse({ ...base, welcomeTemplate: 'disco' }).success).toBe(false);
  });
});

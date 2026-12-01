import { upsertWeddingSchema } from './upsert-wedding.dto';

const base = {
  brideName: 'Ruwanthi',
  groomName: 'Kasun',
  weddingDate: '2026-11-14T10:00:00+05:30',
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

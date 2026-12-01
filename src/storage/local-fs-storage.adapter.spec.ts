import { LocalFsStorageAdapter } from './local-fs-storage.adapter';

describe('LocalFsStorageAdapter.extractKeyFromUrl', () => {
  const adapter = new LocalFsStorageAdapter();
  const key = 'assets/weddings/admin1/cover/1796106655532-vmepnb.jpg';

  // Regression: path.normalize turned "/" into "\" on Windows, so the
  // "v1/media/" prefix was never stripped and getWedding handed the admin a
  // doubled /v1/media/v1/media/... URL that 404s — uploads "succeeded" but
  // the image never showed, and replaced files were never deleted.
  it('strips the media proxy prefix and keeps forward slashes on every OS', () => {
    expect(adapter.extractKeyFromUrl(`http://localhost:4000/v1/media/${key}`)).toBe(key);
  });

  it('round-trips with buildPublicUrl', () => {
    const url = adapter.buildPublicUrl(key);
    expect(adapter.buildPublicUrl(adapter.extractKeyFromUrl(url)!)).toBe(url);
  });

  it('returns null for something that is not a URL', () => {
    expect(adapter.extractKeyFromUrl('not a url')).toBeNull();
  });
});

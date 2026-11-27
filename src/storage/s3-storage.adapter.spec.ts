import { S3StorageAdapter } from './s3-storage.adapter';

describe('S3StorageAdapter', () => {
  const adapter = new S3StorageAdapter();

  describe('buildPublicUrl', () => {
    it('routes through the media proxy base URL', () => {
      expect(adapter.buildPublicUrl('assets/weddings/a1/cover/1-x.jpg')).toContain(
        '/v1/media/assets/weddings/a1/cover/1-x.jpg',
      );
    });
  });

  describe('extractKeyFromUrl', () => {
    it('strips the v1/media/ prefix from a proxy URL', () => {
      expect(adapter.extractKeyFromUrl('http://localhost:4000/v1/media/assets/weddings/a1/cover/1-x.jpg')).toBe(
        'assets/weddings/a1/cover/1-x.jpg',
      );
    });

    it('returns the raw path for a direct S3 URL', () => {
      expect(adapter.extractKeyFromUrl('https://bucket.s3.us-east-1.amazonaws.com/assets/x.jpg')).toBe(
        'assets/x.jpg',
      );
    });

    it('returns null for an unparsable URL', () => {
      expect(adapter.extractKeyFromUrl('not a url')).toBeNull();
    });
  });
});

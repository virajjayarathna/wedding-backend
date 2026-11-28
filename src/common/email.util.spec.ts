import { normalizeEmail, isSimpleEmail } from './email.util';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Jane@Example.COM  ')).toBe('jane@example.com');
  });
});

describe('isSimpleEmail', () => {
  it('accepts a plain ascii address', () => {
    expect(isSimpleEmail('jane.doe+test@example.co.uk')).toBe(true);
  });

  it('rejects unicode / accented characters', () => {
    expect(isSimpleEmail('jané@example.com')).toBe(false);
  });

  it('rejects missing @ or domain', () => {
    expect(isSimpleEmail('not-an-email')).toBe(false);
    expect(isSimpleEmail('jane@')).toBe(false);
  });
});

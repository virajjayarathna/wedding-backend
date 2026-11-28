import { validatePhoneE164 } from './phone.util';

describe('validatePhoneE164', () => {
  it('accepts a valid Sri Lankan number with no leading 0', () => {
    expect(validatePhoneE164('+94702675393')).toEqual({ valid: true });
  });

  it('rejects a Sri Lankan number that kept the leading 0', () => {
    const result = validatePhoneE164('+940702675393');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/leading 0/);
  });

  it('rejects wrong length for the selected country', () => {
    const result = validatePhoneE164('+9470267539'); // 8 digits, LK needs 9
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/9 digits/);
  });

  it('rejects non-digit characters after the +', () => {
    expect(validatePhoneE164('+94-70-267-5393').valid).toBe(false);
  });

  it('rejects a missing +', () => {
    expect(validatePhoneE164('94702675393').valid).toBe(false);
  });

  it('rejects an unsupported country code', () => {
    expect(validatePhoneE164('+99912345').valid).toBe(false);
  });

  it('accepts a valid US number (10 digits)', () => {
    expect(validatePhoneE164('+14155552671')).toEqual({ valid: true });
  });
});

/**
 * Phone validation for admin accounts. The frontend sends a single E.164
 * string (dial code the superadmin picked from a dropdown + the national
 * number the superadmin typed), so validation here re-derives the country
 * from the dial code and checks digit count against it — it never trusts
 * the client's own length check.
 *
 * Ranges are the common min/max significant-digit counts for each dial
 * code (mobile + landline); this is not an exhaustive libphonenumber-grade
 * table, but it is enough to reject obviously wrong input (missing
 * digits, a leading trunk 0 left in, a country we don't support yet).
 */
interface DialRange {
  min: number;
  max: number;
}

// Ordered longest-dial-code-first so "358" (Finland) isn't mistaken for "35x".
const DIAL_RANGES: Record<string, DialRange> = {
  '94': { min: 9, max: 9 }, // Sri Lanka
  '91': { min: 10, max: 10 }, // India
  '1': { min: 10, max: 10 }, // USA / Canada
  '44': { min: 10, max: 10 }, // UK
  '86': { min: 11, max: 11 }, // China
  '81': { min: 9, max: 10 }, // Japan
  '61': { min: 9, max: 9 }, // Australia
  '64': { min: 8, max: 9 }, // New Zealand
  // Europe
  '49': { min: 10, max: 11 }, // Germany
  '33': { min: 9, max: 9 }, // France
  '39': { min: 9, max: 10 }, // Italy
  '34': { min: 9, max: 9 }, // Spain
  '31': { min: 9, max: 9 }, // Netherlands
  '32': { min: 8, max: 9 }, // Belgium
  '41': { min: 9, max: 9 }, // Switzerland
  '43': { min: 10, max: 11 }, // Austria
  '46': { min: 7, max: 9 }, // Sweden
  '47': { min: 8, max: 8 }, // Norway
  '45': { min: 8, max: 8 }, // Denmark
  '358': { min: 9, max: 10 }, // Finland
  '353': { min: 9, max: 9 }, // Ireland
  '351': { min: 9, max: 9 }, // Portugal
  '30': { min: 10, max: 10 }, // Greece
  '48': { min: 9, max: 9 }, // Poland
  '420': { min: 9, max: 9 }, // Czech Republic
  '36': { min: 8, max: 9 }, // Hungary
  '40': { min: 9, max: 9 }, // Romania
  '359': { min: 8, max: 9 }, // Bulgaria
  '385': { min: 8, max: 9 }, // Croatia
  '421': { min: 9, max: 9 }, // Slovakia
  '386': { min: 8, max: 8 }, // Slovenia
  '372': { min: 7, max: 8 }, // Estonia
  '371': { min: 8, max: 8 }, // Latvia
  '370': { min: 8, max: 8 }, // Lithuania
  '352': { min: 6, max: 9 }, // Luxembourg
  '356': { min: 8, max: 8 }, // Malta
  '357': { min: 8, max: 8 }, // Cyprus
  '354': { min: 7, max: 7 }, // Iceland
  '377': { min: 8, max: 9 }, // Monaco
  '423': { min: 7, max: 9 }, // Liechtenstein
  '376': { min: 6, max: 6 }, // Andorra
  '378': { min: 6, max: 10 }, // San Marino
  '380': { min: 9, max: 9 }, // Ukraine
  '375': { min: 9, max: 9 }, // Belarus
  '373': { min: 8, max: 8 }, // Moldova
  '355': { min: 9, max: 9 }, // Albania
  '387': { min: 8, max: 8 }, // Bosnia and Herzegovina
  '381': { min: 8, max: 9 }, // Serbia
  '382': { min: 8, max: 8 }, // Montenegro
  '389': { min: 8, max: 8 }, // North Macedonia
  '383': { min: 8, max: 8 }, // Kosovo
};

const DIAL_CODES_BY_LENGTH_DESC = Object.keys(DIAL_RANGES).sort((a, b) => b.length - a.length);

export interface PhoneValidationResult {
  valid: boolean;
  error?: string;
}

/** Validates a full E.164 string, e.g. "+94701234567". */
export function validatePhoneE164(phone: string): PhoneValidationResult {
  if (!phone.startsWith('+')) {
    return { valid: false, error: 'Phone number must start with + followed by the country code.' };
  }
  const digits = phone.slice(1);
  if (!/^[0-9]+$/.test(digits)) {
    return { valid: false, error: 'Phone number must contain only digits after the country code.' };
  }

  const dial = DIAL_CODES_BY_LENGTH_DESC.find((code) => digits.startsWith(code));
  if (!dial) {
    return { valid: false, error: 'Unsupported country code.' };
  }

  const national = digits.slice(dial.length);
  if (national.startsWith('0')) {
    return { valid: false, error: 'Drop the leading 0 — enter the number as dialed after the country code.' };
  }

  const range = DIAL_RANGES[dial];
  if (national.length < range.min || national.length > range.max) {
    const expected = range.min === range.max ? `${range.min} digits` : `${range.min}-${range.max} digits`;
    return { valid: false, error: `Enter ${expected} after the +${dial} country code.` };
  }

  return { valid: true };
}

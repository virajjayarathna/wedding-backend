/**
 * Email normalization/validation shared by every DTO and the login lookup.
 * Keeps stored addresses in one canonical form (trimmed, lowercase, plain
 * ASCII letters/digits) so "Jane@Example.com" and "jane@example.com" are
 * the same account and can't be used to bypass the unique-email check.
 */
const SIMPLE_EMAIL_PATTERN =
  /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** True for a normalized email made only of plain ASCII letters/digits and . _ % + - @ */
export function isSimpleEmail(email: string): boolean {
  return SIMPLE_EMAIL_PATTERN.test(email);
}

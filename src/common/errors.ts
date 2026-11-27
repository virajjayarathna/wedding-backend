/**
 * Shared typed-error vocabulary for every HTTP-facing failure in this
 * codebase. DomainErrorFilter catches these and maps each to its HTTP
 * status — no controller/service needs its own try/catch for them.
 */
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class UnauthorizedError extends DomainError {}
export class ForbiddenError extends DomainError {}
export class NotFoundError extends DomainError {}
export class ConflictError extends DomainError {}
export class BadRequestError extends DomainError {}
/** Maps to HTTP 410 — a guest invite link whose grace period has lapsed. */
export class GoneError extends DomainError {}

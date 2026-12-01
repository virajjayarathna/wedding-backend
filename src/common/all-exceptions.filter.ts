import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import type { ZodIssue } from 'zod';
import { config } from '../config/env';

/** "rsvpContacts.0.phone" → "Rsvp contacts 1 phone". */
function fieldLabel(path: (string | number)[]): string {
  const words = path
    .map((part) => (typeof part === 'number' ? String(part + 1) : part.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()))
    .join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Custom messages (refine) are written as full sentences that already name
 * the field; zod's built-in ones ("Required", "Invalid datetime") need the
 * field name in front to make sense on their own.
 */
export function describeIssue(issue: ZodIssue): string {
  if (issue.code === 'custom' || issue.path.length === 0) return issue.message;
  return `${fieldLabel(issue.path)}: ${issue.message}`;
}

/**
 * Last-resort fallback. DomainErrorFilter and PrismaErrorFilter handle the
 * expected cases; anything reaching here is a genuine bug, logged and
 * returned as a plain 500 (HttpException instances, e.g. from nestjs-zod's
 * validation pipe, keep their own status/body).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    // nestjs-zod's default body is just "Validation failed" — useless to an
    // admin staring at a toast. Spell out what's wrong with which field.
    if (exception instanceof ZodValidationException) {
      const issues = exception.getZodError().issues;
      response.status(HttpStatus.BAD_REQUEST).json({
        success: false,
        message: issues.map(describeIssue).join(' ') || 'Some fields are invalid.',
        errors: issues,
      });
      return;
    }

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    const err = exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error(`Unhandled error: ${err.message}`, err.stack);

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error',
      ...(config.isDev && { stack: err.stack }),
    });
  }
}

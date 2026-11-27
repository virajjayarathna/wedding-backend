import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { config } from '../config/env';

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

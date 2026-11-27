import { ArgumentsHost } from '@nestjs/common';
import { DomainErrorFilter } from './domain-error.filter';
import { ConflictError, GoneError, NotFoundError, UnauthorizedError } from './errors';

function hostWith() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('DomainErrorFilter', () => {
  const filter = new DomainErrorFilter();

  it.each([
    [new UnauthorizedError('nope'), 401],
    [new NotFoundError('nope'), 404],
    [new ConflictError('nope'), 409],
    [new GoneError('nope'), 410],
  ])('maps %p to status %i', (error, expectedStatus) => {
    const { host, status, json } = hostWith();
    filter.catch(error as any, host);
    expect(status).toHaveBeenCalledWith(expectedStatus);
    expect(json).toHaveBeenCalledWith({ success: false, message: 'nope' });
  });
});

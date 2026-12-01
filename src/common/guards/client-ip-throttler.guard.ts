import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { config } from '../../config/env';
import { resolveClientTracker, type TrackableRequest } from '../client-tracker.util';

/** ThrottlerGuard keyed on the real guest IP — see resolveClientTracker. */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    return resolveClientTracker(req as unknown as TrackableRequest, config.internalApiKey);
  }
}

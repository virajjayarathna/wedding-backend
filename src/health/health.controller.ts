import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { config } from '../config/env';

@SkipThrottle()
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      success: true,
      service: 'wedding-backend',
      timestamp: new Date().toISOString(),
      environment: config.nodeEnv,
    };
  }
}

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitService } from './rate-limit.service';
import { RATE_LIMIT_KEY, RateLimitOptions } from './rate-limit.decorator';
import { Response } from 'express';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimitService: RateLimitService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse<Response>();

    // Retrieve endpoint-specific or controller-specific rate limit options
    const meta = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Determine identifier: API Key ID > User ID > Client IP
    const apiKeyId = request.user?.apiKeyId;
    const userId = request.user?.id;
    const ip = request.ip || request.connection?.remoteAddress || '127.0.0.1';

    const prefix = meta?.prefix || 'api';
    const baseId = apiKeyId ? `key:${apiKeyId}` : userId ? `usr:${userId}` : `ip:${ip}`;
    const identifier = `${prefix}:${baseId}`;

    const limit = meta?.limit || request.user?.reseller?.rateLimitPerMinute || 100;
    const ttl = meta?.ttl !== undefined ? meta.ttl : 60; // default 60s window if not specified

    const result = this.rateLimitService.checkRateLimit(identifier, limit, ttl);

    // Set standard rate limit headers
    response.setHeader('X-RateLimit-Limit', result.limit);
    response.setHeader('X-RateLimit-Remaining', result.remaining);
    response.setHeader('X-RateLimit-Reset', result.resetInSeconds);

    if (!result.allowed) {
      response.setHeader('Retry-After', result.resetInSeconds);
      const unit = ttl === 1 ? 'second' : `${ttl} seconds`;
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: `Too many requests. Limit is ${result.limit} requests per ${unit}. Please throttle your requests.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}

import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit_options';

export interface RateLimitOptions {
  limit: number;
  ttl?: number; // in seconds (default: 1)
  prefix?: string;
}

/**
 * Decorator to configure custom rate limits per endpoint or controller.
 * e.g. @RateLimit({ limit: 20, ttl: 1, prefix: 'order' }) -> 20 requests/second
 */
export const RateLimit = (options: RateLimitOptions | number, ttl: number = 1) => {
  const opts: RateLimitOptions =
    typeof options === 'number'
      ? { limit: options, ttl }
      : { limit: options.limit, ttl: options.ttl ?? 1, prefix: options.prefix };
  return SetMetadata(RATE_LIMIT_KEY, opts);
};


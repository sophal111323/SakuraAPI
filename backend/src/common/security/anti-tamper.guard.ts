import {
  Injectable,
  CanActivate,
  ExecutionContext,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class AntiTamperGuard implements CanActivate {
  private readonly logger = new Logger(AntiTamperGuard.name);

  // In-memory sliding Nonce cache to prevent Replay Attacks (Burp Suite Repeater)
  private static readonly nonceCache = new Map<string, number>();

  // Maximum allowed timestamp drift (60 seconds)
  private readonly MAX_TIMESTAMP_DRIFT_MS = 60 * 1000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    // 1. Replay Attack Prevention via Nonce
    const nonce =
      (request.headers['x-nonce'] as string) ||
      (request.headers['x-request-id'] as string);

    if (nonce) {
      this.cleanupExpiredNonces();

      if (AntiTamperGuard.nonceCache.has(nonce)) {
        this.logger.warn(`🚨 Replay attack blocked! Duplicate Nonce: ${nonce}`);
        throw new ConflictException({
          code: 'REPLAY_ATTACK_DETECTED',
          message: 'Duplicate request detected. This request has already been executed.',
        });
      }

      // Store nonce with 2-minute expiration
      AntiTamperGuard.nonceCache.set(nonce, Date.now() + 2 * 60 * 1000);
    }

    // 2. Timestamp Freshness Check
    const rawTimestamp =
      (request.headers['x-timestamp'] as string) ||
      (request.headers['x-request-timestamp'] as string);

    if (rawTimestamp) {
      const timestampMs = Number(rawTimestamp);
      if (isNaN(timestampMs)) {
        throw new BadRequestException({
          code: 'INVALID_TIMESTAMP',
          message: 'X-Timestamp must be a valid numeric unix timestamp in milliseconds.',
        });
      }

      const now = Date.now();
      const diff = Math.abs(now - timestampMs);

      if (diff > this.MAX_TIMESTAMP_DRIFT_MS) {
        this.logger.warn(`⚠️ Request timestamp drift too large (${diff}ms). Rejected.`);
        throw new BadRequestException({
          code: 'REQUEST_EXPIRED',
          message: `Request timestamp is outside the allowed 60-second window (drift: ${Math.round(diff / 1000)}s).`,
        });
      }
    }

    // 3. Payload Integrity Check (HMAC Signature against Burp Suite Intercept)
    const signature =
      (request.headers['x-signature'] as string) ||
      (request.headers['x-sakura-signature'] as string);

    if (signature) {
      const secret =
        request.user?.reseller?.webhookSecret ||
        request.user?.apiKeyHash ||
        request.user?.apiKeyId ||
        process.env.JWT_SECRET;

      const bodyStr = request.rawBody
        ? typeof request.rawBody === 'string'
          ? request.rawBody
          : request.rawBody instanceof Buffer
          ? request.rawBody.toString('utf-8')
          : JSON.stringify(request.body || {})
        : request.body && Object.keys(request.body).length > 0
        ? JSON.stringify(request.body)
        : '';

      const method = request.method.toUpperCase();
      const path = request.originalUrl || request.url;
      const ts = rawTimestamp || '';

      const dataToSign = `${method}|${path}|${ts}|${bodyStr}`;
      const expectedSig =
        'sha256=' +
        crypto.createHmac('sha256', secret || 'default-secret').update(dataToSign).digest('hex');

      // Timing-safe comparison to prevent timing attacks
      const sigBuffer = Buffer.from(signature);
      const expectedBuffer = Buffer.from(expectedSig);

      if (
        sigBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
      ) {
        this.logger.warn(`🚨 Request Tampering Detected! Payload was modified in-transit.`);
        throw new ForbiddenException({
          code: 'REQUEST_TAMPERED',
          message:
            'Request body or parameters were altered in-transit. HMAC signature verification failed.',
        });
      }

      this.logger.log(`✓ Request signature verified successfully for ${path}`);
    }

    return true;
  }

  private cleanupExpiredNonces() {
    const now = Date.now();
    for (const [nonce, expiresAt] of AntiTamperGuard.nonceCache.entries()) {
      if (now > expiresAt) {
        AntiTamperGuard.nonceCache.delete(nonce);
      }
    }
  }
}

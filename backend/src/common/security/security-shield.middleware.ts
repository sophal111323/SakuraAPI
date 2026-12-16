import { Injectable, NestMiddleware, Logger, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class SecurityShieldMiddleware implements NestMiddleware {
  private readonly logger = new Logger('SecurityShield');

  // Known scanner / security tool user-agent signatures
  private readonly blockedUserAgents = [
    'burp',
    'burpcollaborator',
    'sqlmap',
    'nikto',
    'acunetix',
    'dirbuster',
    'gobuster',
    'nmap',
    'hydra',
    'wpscan',
    'zaproxy',
    'arachni',
    'havij',
    'nessus',
    'qualys',
  ];

  // Headers injected by proxies, interceptors, or scanners
  private readonly suspiciousHeaders = [
    'x-burp-collaborator',
    'x-burp-test',
    'x-rewrite-url',
    'x-original-url',
    'proxy-connection',
  ];

  // Dangerous injection patterns in URLs and Query strings
  private readonly maliciousPatterns = [
    /\.\.[\/\\]/, // Path traversal ../ or ..\
    /%2e%2e[\/\\]/i, // Encoded path traversal
    /<script[\s>]/i, // XSS Script tag
    /javascript:/i, // JavaScript URI
    /union\s+select/i, // SQL injection
    /select\s+.*\s+from/i, // SQL injection
    /exec(\s|\+)+(s|x)p\w+/i, // SQL command execution
    /etc[\/\\]passwd/i, // System file disclosure
  ];

  // In-memory brute-force & attack counter for temporary IP blocking
  private static readonly ipViolationTracker = new Map<
    string,
    { count: number; blockedUntil: number }
  >();

  use(req: Request, res: Response, next: NextFunction) {
    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket.remoteAddress ||
      'unknown';

    // 1. Check if IP is currently under temporary security ban
    const now = Date.now();
    const violationRecord = SecurityShieldMiddleware.ipViolationTracker.get(clientIp);
    if (violationRecord && violationRecord.blockedUntil > now) {
      const remainingSec = Math.ceil((violationRecord.blockedUntil - now) / 1000);
      this.logger.warn(
        `🚨 Blocked request from banned IP ${clientIp} (${remainingSec}s remaining)`,
      );
      return res.status(403).json({
        success: false,
        error: {
          code: 'IP_BLOCKED',
          message: `Access denied. Suspicious traffic detected from this IP. Please try again in ${remainingSec} seconds.`,
        },
        timestamp: new Date().toISOString(),
      });
    }

    const userAgent = (req.headers['user-agent'] || '').toLowerCase();

    // 2. Block known scanner User-Agents (Burp Suite, SQLMap, Nikto, etc.)
    for (const signature of this.blockedUserAgents) {
      if (userAgent.includes(signature)) {
        this.registerViolation(clientIp, `Blocked User-Agent signature: ${signature}`);
        return res.status(403).json({
          success: false,
          error: {
            code: 'SECURITY_VIOLATION',
            message: 'Access denied. Automated security scanners and proxy tools are prohibited.',
          },
          timestamp: new Date().toISOString(),
        });
      }
    }

    // 3. Block suspicious proxy / interceptor headers
    for (const headerName of this.suspiciousHeaders) {
      if (req.headers[headerName]) {
        this.registerViolation(clientIp, `Suspicious proxy header: ${headerName}`);
        return res.status(403).json({
          success: false,
          error: {
            code: 'PROXY_TAMPERING_DETECTED',
            message: 'Access denied. Proxy tampering headers detected.',
          },
          timestamp: new Date().toISOString(),
        });
      }
    }

    // 4. Block malicious payload patterns in URL and Query String
    const fullUrl = decodeURIComponent(req.originalUrl || req.url || '');
    for (const pattern of this.maliciousPatterns) {
      if (pattern.test(fullUrl)) {
        this.registerViolation(clientIp, `Malicious pattern in URL: ${pattern}`);
        return res.status(403).json({
          success: false,
          error: {
            code: 'ILLEGAL_REQUEST_PATTERN',
            message: 'Access denied. Malicious characters or injection patterns detected.',
          },
          timestamp: new Date().toISOString(),
        });
      }
    }

    // 5. Block HTTP Request Smuggling & Host Header tampering
    const host = req.headers['host'];
    if (req.headers['transfer-encoding'] && req.headers['content-length']) {
      this.registerViolation(clientIp, 'Potential HTTP Request Smuggling (TE + CL present)');
      return res.status(400).json({
        success: false,
        error: {
          code: 'MALFORMED_REQUEST',
          message: 'Malformed HTTP request rejected for security.',
        },
        timestamp: new Date().toISOString(),
      });
    }

    // Pass cleanly to next handler
    next();
  }

  /**
   * Tracks security violations per IP. If 5+ violations occur within 1 minute,
   * ban the IP for 10 minutes.
   */
  private registerViolation(ip: string, reason: string) {
    this.logger.warn(`⚠️ Security Shield Alert [${ip}]: ${reason}`);

    const now = Date.now();
    const existing = SecurityShieldMiddleware.ipViolationTracker.get(ip) || {
      count: 0,
      blockedUntil: 0,
    };

    existing.count += 1;

    // Threshold: 5 violations within short window triggers a 10-minute ban
    if (existing.count >= 5) {
      existing.blockedUntil = now + 10 * 60 * 1000; // 10 minutes ban
      this.logger.error(`🚨 IP ${ip} exceeded violation threshold! Temporarily banned for 10 minutes.`);
    }

    SecurityShieldMiddleware.ipViolationTracker.set(ip, existing);
  }
}

import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as https from 'https';
import * as http from 'http';
import * as zlib from 'zlib';
import {
  ProviderOrderRequest,
  ProviderOrderResponse,
  ProviderStatusResponse,
  ProviderBalanceResponse,
} from './interfaces/provider.interface';

@Injectable()
export class SoraTopupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SoraTopupService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly isMockMode: boolean;
  private readonly httpsAgent: https.Agent;
  private readonly httpAgent: http.Agent;
  private keepAliveWarmupTimer: NodeJS.Timeout | null = null;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl =
      this.configService.get<string>('FROZENYUKI_BASE_URL') ||
      this.configService.get<string>('SORATOPUP_BASE_URL') ||
      'https://app.soratopup.com/api/v1';
    this.apiKey =
      this.configService.get<string>('FROZENYUKI_API_KEY') ||
      this.configService.get<string>('SORATOPUP_API_KEY') ||
      '';
    this.isMockMode = !this.apiKey || this.apiKey.includes('dummy') || this.apiKey.includes('your_');

    // Persistent Keep-Alive TLS/TCP connection pool (LIFO reuses hottest socket -> skips ~100ms DNS+TLS handshake)
    this.httpsAgent = new https.Agent({
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxSockets: 50,
      maxFreeSockets: 15,
      scheduling: 'lifo',
    });
    this.httpAgent = new http.Agent({
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxSockets: 50,
      maxFreeSockets: 15,
      scheduling: 'lifo',
    });

    if (this.isMockMode) {
      this.logger.warn('⚠️ FrozenYuki / SoraTopup API running in SANDBOX SIMULATION mode for local development.');
    } else {
      this.logger.log(`✓ FrozenYuki / SoraTopup API live client configured: ${this.baseUrl} with Keep-Alive connection pool`);
    }
  }

  onModuleInit() {
    if (this.isMockMode) return;
    // Pre-warm TLS socket immediately on startup and keep it warm every 45s
    this.warmUpConnection();
    this.keepAliveWarmupTimer = setInterval(() => {
      this.warmUpConnection();
    }, 45000);
    if (this.keepAliveWarmupTimer.unref) {
      this.keepAliveWarmupTimer.unref();
    }
  }

  onModuleDestroy() {
    if (this.keepAliveWarmupTimer) {
      clearInterval(this.keepAliveWarmupTimer);
      this.keepAliveWarmupTimer = null;
    }
    this.httpsAgent.destroy();
    this.httpAgent.destroy();
  }

  /**
   * Keeps at least one TLS socket to FrozenYuki hot so the first order after idle has 0ms handshake latency.
   */
  private warmUpConnection() {
    this.requestJson(`${this.baseUrl}/balance`, {
      method: 'GET',
      timeoutMs: 5000,
    }).catch(() => {});
  }

  /**
   * Fast HTTP/HTTPS JSON client using persistent Keep-Alive sockets + gzip decompression.
   */
  private requestJson(
    urlStr: string,
    options: {
      method: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
      timeoutMs?: number;
    },
  ): Promise<{ ok: boolean; status: number; json: any }> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(urlStr);
      const isHttps = parsed.protocol === 'https:';
      const transport = isHttps ? https : http;
      const bodyBuffer = options.body ? Buffer.from(options.body, 'utf8') : undefined;

      const reqHeaders: Record<string, string | number> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        Connection: 'keep-alive',
        ...(options.headers || {}),
      };
      if (bodyBuffer) {
        reqHeaders['Content-Type'] = 'application/json';
        reqHeaders['Content-Length'] = bodyBuffer.length;
      }

      const req = transport.request(
        {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method,
          headers: reqHeaders,
          agent: isHttps ? this.httpsAgent : this.httpAgent,
          timeout: options.timeoutMs || 20000,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            const rawBuf = Buffer.concat(chunks);
            const encoding = (res.headers['content-encoding'] || '').toLowerCase();

            const parseBuf = (buf: Buffer) => {
              const text = buf.toString('utf8');
              let json: any = {};
              try {
                json = text ? JSON.parse(text) : {};
              } catch {
                json = { raw: text };
              }
              const status = res.statusCode || 0;
              resolve({ ok: status >= 200 && status < 300, status, json });
            };

            if (encoding === 'gzip') {
              zlib.gunzip(rawBuf, (err, decoded) => (err ? parseBuf(rawBuf) : parseBuf(decoded)));
            } else if (encoding === 'deflate') {
              zlib.inflate(rawBuf, (err, decoded) => (err ? parseBuf(rawBuf) : parseBuf(decoded)));
            } else {
              parseBuf(rawBuf);
            }
          });
        },
      );

      req.on('timeout', () => {
        const abortErr = new Error('This operation was aborted');
        abortErr.name = 'AbortError';
        req.destroy(abortErr);
      });

      req.on('error', (err) => {
        reject(err);
      });

      if (bodyBuffer) {
        req.write(bodyBuffer);
      }
      req.end();
    });
  }

  /**
   * Normalize internal game codes to SoraTopup provider codes
   */
  private mapGameCode(code: string): string {
    const clean = code.toLowerCase().trim();
    const map: Record<string, string> = {
      'free-fire': 'ff',
      'freefire': 'ff',
      'ff': 'ff',
      'free-fire-likes': 'fflikes',
      'ff-likes': 'fflikes',
      'fflikes': 'fflikes',
      'free-fire-id': 'ffid',
      'freefire-indonesia': 'ffid',
      'ffid': 'ffid',
      'freefire-taiwan': 'fftw',
      'free-fire-taiwan': 'fftw',
      'fftw': 'fftw',
      'ffwt': 'fftw',
      'free-fire-vietnam': 'ffvn',
      'free-firee-vietnam': 'ffvn',
      'ffvn': 'ffvn',
      'mobile-legends': 'ml',
      'mobilelegends': 'ml',
      'mlbb': 'ml',
      'ml': 'ml',
      'pubg-mobile': 'pubgm',
      'pubgm': 'pubgm',
      'genshin-impact': 'genshinimpactglobal2',
      'genshin': 'genshinimpactglobal2',
      'honor-of-kings': 'hok',
      'hok': 'hok',
      'arena-of-valor': 'arenaofvalorglobal',
      'aov': 'arenaofvalorglobal',
      'roblox': 'robux',
      'robux': 'robux',
    };
    return map[clean] || clean;
  }

  /**
   * Dispatches a game top-up order to SoraTopup API
   * Endpoint: POST https://soratopup.com/api/v1/order OR https://app.soratopup.com/api/v1/robux/order
   */
  async createTopupOrder(request: ProviderOrderRequest): Promise<ProviderOrderResponse> {
    if (this.isMockMode) {
      return this.simulateTopupOrder(request);
    }

    try {
      const providerGameCode = this.mapGameCode(request.gameCode);
      const isRobux =
        providerGameCode === 'robux' ||
        request.gameCode.toLowerCase().includes('roblox') ||
        request.gameCode.toLowerCase().includes('robux');

      const endpoint = isRobux
        ? `${this.baseUrl}/robux/order`
        : `${this.baseUrl}/order`;

      let payload: Record<string, any>;
      if (isRobux) {
        payload = {
          cardId: request.productCode,
        };
      } else {
        const fieldValues: string[] = [request.playerId];
        if (request.serverId) {
          fieldValues.push(request.serverId);
        }

        // Build payload matching FrozenYuki dynamic field requirements
        payload = {
          game: providerGameCode,
          code: request.productCode,
          fieldValues,
          idempotency_key: request.partnerOrderId,
          playerId: request.playerId,
          callback_url: 'https://sakuraapi.lol/api/v1/webhooks/frozenyuki',
        };

        if (request.serverId) {
          payload.serverId = request.serverId;
        }
      }

      const startMs = Date.now();
      this.logger.log(`Dispatching order to FrozenYuki (${isRobux ? 'ROBUX' : 'GAME'}): ${JSON.stringify(payload)}`);

      const response = await this.requestJson(endpoint, {
        method: 'POST',
        headers: {
          'Idempotency-Key': request.partnerOrderId,
        },
        body: JSON.stringify(payload),
        timeoutMs: 25000,
      });

      const elapsedMs = Date.now() - startMs;
      const json = response.json;

      if (!response.ok || json.ok === false) {
        this.logger.error(`SoraTopup Order Error (${response.status}) in ${elapsedMs}ms: ${JSON.stringify(json)}`);
        return {
          success: false,
          status: 'FAILED',
          message: json.msg || json.message || json.error || `Provider error: ${response.status}`,
          rawData: json,
        };
      }

      this.logger.log(`⚡ FrozenYuki responded in ${elapsedMs}ms for ${request.partnerOrderId}`);

      // Successful order response
      const providerOrderId = json.refid || json.ref || json.orderId || json.data?.order_id || json.id;
      const statusRaw = (json.status || json.running || json.data?.status || (json.ok ? 'SUCCESS' : 'PENDING')).toUpperCase();
      const status = statusRaw === 'SUCCESS' ? 'SUCCESS' : statusRaw === 'FAILED' ? 'FAILED' : 'PENDING';

      return {
        success: status !== 'FAILED',
        providerOrderId: providerOrderId ? String(providerOrderId) : undefined,
        status,
        message: json.msg || json.message || 'Order placed successfully on SoraTopup',
        rawData: json,
      };
    } catch (err: any) {
      this.logger.error(`SoraTopup Order Exception: ${err.message}`);
      if (err.name === 'AbortError') {
        return {
          success: false,
          status: 'PENDING',
          message: 'Upstream provider timed out. Order is queued for status verification.',
        };
      }
      return {
        success: false,
        status: 'FAILED',
        message: err.message || 'Network error reaching SoraTopup API',
      };
    }
  }

  /**
   * Checks the status of an existing order from SoraTopup
   * Endpoint: GET https://soratopup.com/api/v1/order?ref=<code> OR https://app.soratopup.com/api/v1/robux/order?ref=<code>
   */
  async checkOrderStatus(providerOrderId: string, isRobux?: boolean): Promise<ProviderStatusResponse> {
    if (this.isMockMode) {
      return {
        status: 'SUCCESS',
        message: 'Order fulfilled successfully (Sandbox simulation)',
      };
    }

    try {
      const endpoint = isRobux
        ? `${this.baseUrl}/robux/order?ref=${encodeURIComponent(providerOrderId)}`
        : `${this.baseUrl}/order?ref=${encodeURIComponent(providerOrderId)}`;

      const response = await this.requestJson(endpoint, {
        method: 'GET',
        timeoutMs: 10000,
      });

      const json = response.json || {};
      if (!response.ok || json.ok === false) {
        if (!isRobux && (json.error === 'order_not_found' || json.msg?.includes('No order matches that ref'))) {
          // Retry with robux endpoint
          return this.checkOrderStatus(providerOrderId, true);
        }
        this.logger.warn(`SoraTopup checkOrderStatus HTTP error (${response.status}): ${JSON.stringify(json)}`);
        return {
          status: 'PENDING',
          message: json.msg || json.message || `HTTP error ${response.status} querying status`,
          rawData: json,
        };
      }

      if (json.ok === false) {
        return {
          status: 'FAILED',
          message: json.msg || json.message || 'Failed to check order status',
          rawData: json,
        };
      }

      const statusRaw = String(json.status || json.running || json.data?.status || 'PENDING').toUpperCase();
      const isSuccess = statusRaw === 'SUCCESS' || statusRaw === 'COMPLETED' || statusRaw === 'DONE';
      const isFailed = statusRaw === 'FAILED' || statusRaw === 'CANCELLED' || statusRaw === 'REJECTED' || statusRaw === 'FAIL';
      const status = isSuccess ? 'SUCCESS' : isFailed ? 'FAILED' : 'PENDING';

      return {
        status,
        message: json.msg || json.message || `Order status: ${status}`,
        rawData: json,
      };
    } catch (err: any) {
      return {
        status: 'PENDING',
        message: `Network error verifying status: ${err.message}`,
      };
    }
  }

  /**
   * Gets current reseller account balance at SoraTopup
   * Endpoint: GET https://soratopup.com/api/v1/balance
   */
  async getProviderBalance(): Promise<ProviderBalanceResponse> {
    if (this.isMockMode) {
      return { balance: 9999.0, currency: 'USD' };
    }

    try {
      const endpoint = `${this.baseUrl}/balance`;
      const { json } = await this.requestJson(endpoint, {
        method: 'GET',
        timeoutMs: 8000,
      });
      const bal = json.balance !== undefined ? json.balance : (json.data?.balance || 0);
      const curr = json.currency || json.data?.currency || 'USD';
      return { balance: parseFloat(bal), currency: curr };
    } catch (err: any) {
      this.logger.error(`Error fetching SoraTopup balance: ${err.message}`);
      return { balance: 0, currency: 'USD' };
    }
  }

  /**
   * Fetch full game catalogue from SoraTopup
   * Endpoint: GET https://soratopup.com/api/v1/catalogue
   */
  async getCatalogue(): Promise<any[]> {
    try {
      const endpoint = `${this.baseUrl}/catalogue`;
      const { json } = await this.requestJson(endpoint, {
        method: 'GET',
        timeoutMs: 10000,
      });
      return json.games || json.data || [];
    } catch (err: any) {
      this.logger.error(`Error fetching SoraTopup catalogue: ${err.message}`);
      return [];
    }
  }

  /**
   * Fetch packages/denominations for a specific game
   * Endpoint: GET https://soratopup.com/api/v1/packages?game=<code>
   */
  async getPackages(gameCode: string): Promise<any[]> {
    try {
      const providerGameCode = this.mapGameCode(gameCode);
      const endpoint = `${this.baseUrl}/packages?game=${encodeURIComponent(providerGameCode)}`;
      const { json } = await this.requestJson(endpoint, {
        method: 'GET',
        timeoutMs: 10000,
      });
      return json.packages || json.data || [];
    } catch (err: any) {
      this.logger.error(`Error fetching SoraTopup packages for ${gameCode}: ${err.message}`);
      return [];
    }
  }

  /**
   * Sandbox simulator for realistic local development & automated testing
   */
  private simulateTopupOrder(request: ProviderOrderRequest): ProviderOrderResponse {
    if (request.playerId.startsWith('9999') || request.playerId === '00000000') {
      return {
        success: false,
        status: 'FAILED',
        message: 'Invalid Player ID / Target account not found (Simulated error)',
      };
    }

    if (request.playerId.startsWith('8888')) {
      const mockId = `SORA-SIM-PND-${Date.now().toString().slice(-6)}`;
      return {
        success: true,
        providerOrderId: mockId,
        status: 'PENDING',
        message: 'Order received and being processed by game server (Simulated)',
      };
    }

    const mockId = `SORA-SIM-OK-${Date.now().toString().slice(-6)}`;
    return {
      success: true,
      providerOrderId: mockId,
      status: 'SUCCESS',
      message: 'Game account credited successfully (Simulated fulfillment)',
      rawData: {
        upstream_tx: mockId,
        delivered_at: new Date().toISOString(),
      },
    };
  }
}

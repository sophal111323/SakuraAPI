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
export class SoraTopupPartnerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SoraTopupPartnerService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly isMockMode: boolean;
  private readonly httpsAgent: https.Agent;
  private readonly httpAgent: http.Agent;
  private keepAliveWarmupTimer: NodeJS.Timeout | null = null;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = (
      this.configService.get<string>('SORATOPUP_PARTNER_BASE_URL') ||
      'https://api.soratopup.com/api/v1/partner/v1'
    ).replace(/\/+$/, '');
    this.apiKey =
      this.configService.get<string>('SORATOPUP_PARTNER_API_KEY') || '';
    this.isMockMode =
      !this.apiKey ||
      this.apiKey.includes('dummy') ||
      this.apiKey.includes('your_');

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
      this.logger.warn(
        '⚠️ SoraTopup Partner API running in SANDBOX SIMULATION mode.',
      );
    } else {
      this.logger.log(
        `✓ SoraTopup Partner API live client configured: ${this.baseUrl} with Keep-Alive pool`,
      );
    }
  }

  onModuleInit() {
    if (this.isMockMode) return;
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

  private warmUpConnection() {
    this.requestJson(`${this.baseUrl}/balance`, {
      method: 'GET',
      timeoutMs: 5000,
    }).catch(() => {});
  }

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
      const bodyBuffer = options.body
        ? Buffer.from(options.body, 'utf8')
        : undefined;

      const reqHeaders: Record<string, string | number> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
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
          family: 4,
          agent: isHttps ? this.httpsAgent : this.httpAgent,
          timeout: options.timeoutMs || 25000,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            const rawBuf = Buffer.concat(chunks);
            const encoding = (
              res.headers['content-encoding'] || ''
            ).toLowerCase();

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
              zlib.gunzip(rawBuf, (err, decoded) =>
                err ? parseBuf(rawBuf) : parseBuf(decoded),
              );
            } else if (encoding === 'deflate') {
              zlib.inflate(rawBuf, (err, decoded) =>
                err ? parseBuf(rawBuf) : parseBuf(decoded),
              );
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
   * Preserves explicit admin-configured partner service codes (e.g. ff_my, ff_sg, smile, smile_official),
   * while providing sensible fallbacks if only an internal slug was passed.
   */
  private mapGameCode(code: string): string {
    const clean = (code || '').trim();
    const lower = clean.toLowerCase();
    const fallbackMap: Record<string, string> = {
      'free-fire': 'ff_my',
      freefire: 'ff_my',
      ff: 'ff_my',
      'mobile-legends': 'smile_official',
      mobilelegends: 'smile_official',
      mlbb: 'smile_official',
      ml: 'smile_official',
    };
    return fallbackMap[lower] || clean;
  }

  /**
   * Dispatches a top-up order to SoraTopup Partner v1 API
   * Endpoint: POST https://api.soratopup.com/api/v1/partner/v1/orders
   */
  async createTopupOrder(
    request: ProviderOrderRequest,
  ): Promise<ProviderOrderResponse> {
    if (this.isMockMode) {
      return this.simulateTopupOrder(request);
    }

    try {
      const game = this.mapGameCode(request.gameCode);
      const code = request.productCode.trim();
      const playerId = request.playerId.trim();

      const payload: Record<string, any> = {
        orderId: request.partnerOrderId,
        game,
        code,
        playerId,
      };

      if (request.serverId && request.serverId.trim()) {
        payload.zoneId = request.serverId.trim();
      }

      const startMs = Date.now();
      this.logger.log(
        `Dispatching order to SoraPartner: ${JSON.stringify(payload)}`,
      );

      const response = await this.requestJson(`${this.baseUrl}/orders`, {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 25000,
      });

      const elapsedMs = Date.now() - startMs;
      const json = response.json || {};

      if (!response.ok || json.success === false) {
        this.logger.error(
          `SoraPartner Order Error (${response.status}) in ${elapsedMs}ms: ${JSON.stringify(json)}`,
        );

        // If upstream rate-limited or 5xx, keep pending for verification instead of false refund
        if (response.status >= 500 || response.status === 429) {
          return {
            success: false,
            providerOrderId: request.partnerOrderId,
            status: 'PENDING',
            message:
              json.message ||
              json.error ||
              `SoraPartner temporary error (${response.status}), queued for verification`,
            rawData: json,
          };
        }

        return {
          success: false,
          status: 'FAILED',
          message:
            json.message ||
            json.error ||
            json.msg ||
            `SoraPartner error: ${response.status}`,
          rawData: json,
        };
      }

      const data = json.data || json;
      const statusRaw = String(data.status || 'pending').toLowerCase();
      const providerOrderId = String(
        data.transactionId || data.orderId || request.partnerOrderId,
      );

      this.logger.log(
        `⚡ SoraPartner responded in ${elapsedMs}ms for ${request.partnerOrderId}: status=${statusRaw} (tx=${providerOrderId})`,
      );

      if (
        statusRaw === 'failed' ||
        statusRaw === 'cancelled' ||
        statusRaw === 'rejected' ||
        statusRaw === 'error'
      ) {
        return {
          success: false,
          providerOrderId,
          status: 'FAILED',
          message:
            data.failReason ||
            data.message ||
            data.error ||
            'SoraPartner top-up failed',
          rawData: json,
        };
      }

      const isSuccess =
        statusRaw === 'success' ||
        statusRaw === 'completed' ||
        statusRaw === 'done';

      return {
        success: true,
        providerOrderId,
        status: isSuccess ? 'SUCCESS' : 'PENDING',
        message:
          data.message ||
          `Order ${isSuccess ? 'completed' : 'queued'} via SoraPartner`,
        rawData: json,
      };
    } catch (err: any) {
      this.logger.error(`SoraPartner Order Exception: ${err.message}`);
      if (err.name === 'AbortError') {
        return {
          success: false,
          providerOrderId: request.partnerOrderId,
          status: 'PENDING',
          message:
            'SoraPartner request timed out. Order is queued for status verification.',
        };
      }
      return {
        success: false,
        status: 'FAILED',
        message: err.message || 'Network error reaching SoraPartner API',
      };
    }
  }

  /**
   * Checks order status via GET /orders/{orderIdOrTransactionId}
   */
  async checkOrderStatus(
    providerOrderId: string,
  ): Promise<ProviderStatusResponse> {
    if (this.isMockMode) {
      return {
        status: 'SUCCESS',
        message: 'Order fulfilled successfully (Sandbox simulation)',
      };
    }

    try {
      const endpoint = `${this.baseUrl}/orders/${encodeURIComponent(providerOrderId)}`;
      const response = await this.requestJson(endpoint, {
        method: 'GET',
        timeoutMs: 10000,
      });

      const json = response.json || {};
      if (!response.ok || json.success === false) {
        this.logger.warn(
          `SoraPartner checkOrderStatus HTTP error (${response.status}): ${JSON.stringify(json)}`,
        );
        return {
          status: 'PENDING',
          message:
            json.message ||
            json.error ||
            `HTTP error ${response.status} querying status`,
          rawData: json,
        };
      }

      const data = json.data || json;
      const statusRaw = String(data.status || 'pending').toLowerCase();
      const isSuccess =
        statusRaw === 'success' ||
        statusRaw === 'completed' ||
        statusRaw === 'done';
      const isFailed =
        statusRaw === 'failed' ||
        statusRaw === 'cancelled' ||
        statusRaw === 'rejected' ||
        statusRaw === 'error';

      return {
        status: isSuccess ? 'SUCCESS' : isFailed ? 'FAILED' : 'PENDING',
        message:
          data.failReason ||
          data.message ||
          `SoraPartner order status: ${statusRaw}`,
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
   * Gets current Partner v1 wallet balance
   * Endpoint: GET https://api.soratopup.com/api/v1/partner/v1/balance
   */
  async getProviderBalance(): Promise<ProviderBalanceResponse> {
    if (this.isMockMode) {
      return { balance: 9999.0, currency: 'USD' };
    }

    try {
      const { json } = await this.requestJson(`${this.baseUrl}/balance`, {
        method: 'GET',
        timeoutMs: 8000,
      });
      const bal = json.data?.balance ?? json.balance ?? 0;
      const curr = json.data?.currency || json.currency || 'USD';
      return { balance: parseFloat(bal), currency: curr };
    } catch (err: any) {
      this.logger.error(`Error fetching SoraPartner balance: ${err.message}`);
      return { balance: 0, currency: 'USD' };
    }
  }

  /**
   * Fetches full Partner v1 catalogue items
   */
  async getCatalogue(): Promise<any[]> {
    try {
      const { json } = await this.requestJson(`${this.baseUrl}/catalogue`, {
        method: 'GET',
        timeoutMs: 10000,
      });
      return json.data?.items || json.items || [];
    } catch (err: any) {
      this.logger.error(
        `Error fetching SoraPartner catalogue: ${err.message}`,
      );
      return [];
    }
  }

  private simulateTopupOrder(
    request: ProviderOrderRequest,
  ): ProviderOrderResponse {
    const mockId = `PT-SIM-${Date.now().toString().slice(-6)}`;
    return {
      success: true,
      providerOrderId: mockId,
      status: 'SUCCESS',
      message: 'SoraPartner simulated order success',
      rawData: { orderId: request.partnerOrderId, transactionId: mockId },
    };
  }
}

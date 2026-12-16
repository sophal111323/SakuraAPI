import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ProviderOrderRequest,
  ProviderOrderResponse,
} from './interfaces/provider.interface';

@Injectable()
export class JlaStoreService {
  private readonly logger = new Logger(JlaStoreService.name);
  private readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly isMockMode: boolean;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl =
      this.configService.get<string>('JLASTORE_BASE_URL') ||
      'https://api.jlastore.com/api/reseller';
    this.apiToken =
      this.configService.get<string>('JLASTORE_API_TOKEN') || '';
    this.isMockMode =
      !this.apiToken ||
      this.apiToken.includes('dummy') ||
      this.apiToken.includes('your_');

    if (this.isMockMode) {
      this.logger.warn(
        '⚠️ JLASTORE API running in SANDBOX SIMULATION mode for local development.',
      );
    } else {
      this.logger.log(`✓ JLASTORE API live client configured: ${this.baseUrl}`);
    }
  }

  /**
   * Dispatches a game top-up order to JLASTORE Reseller API
   * Endpoint: POST https://api.jlastore.com/api/reseller/order
   */
  async createTopupOrder(request: ProviderOrderRequest): Promise<ProviderOrderResponse> {
    if (this.isMockMode) {
      return this.simulateTopupOrder(request);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);

      const endpoint = `${this.baseUrl.replace(/\/+$/, '')}/order`;

      // JLASTORE accepts numeric or string item_id
      const rawItem = request.productCode.trim();
      const itemId = !isNaN(Number(rawItem)) ? Number(rawItem) : rawItem;

      const customerInputs: Record<string, any> = {
        player_id: request.playerId,
      };

      if (request.serverId) {
        customerInputs.server_id = request.serverId;
      }

      const payload = {
        api_token: this.apiToken,
        item_id: itemId,
        reference: request.partnerOrderId,
        customer_inputs: customerInputs,
      };

      this.logger.log(`Dispatching order to JLASTORE: ${JSON.stringify(payload)}`);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const json = await response.json().catch(() => null);

      if (
        !response.ok ||
        (json &&
          (json.status === 'error' ||
            json.status === false ||
            json.ok === false ||
            Boolean(json.error)))
      ) {
        this.logger.error(
          `JLASTORE Order Error (${response.status}): ${JSON.stringify(json)}`,
        );
        return {
          success: false,
          status: 'FAILED',
          message:
            json?.message ||
            json?.msg ||
            json?.error ||
            `JLASTORE rejected with HTTP ${response.status}`,
          rawData: json,
        };
      }

      // When JLASTORE responds with status === 'success', mark as SUCCESS immediately.
      // If JLASTORE indicates processing / accepted / pending, keep as PENDING until callback.
      const statusFromJla = String(json?.status || '').toLowerCase();
      const isExplicitSuccess =
        statusFromJla === 'success' ||
        statusFromJla === 'completed' ||
        statusFromJla === 'done' ||
        (json && json.status === undefined && Boolean(json.reference || json.new_balance));
      const isPending =
        statusFromJla === 'processing' ||
        statusFromJla === 'accepted' ||
        statusFromJla === 'pending';

      const providerOrderId =
        json?.reference || json?.order_id || json?.data?.id || request.partnerOrderId;

      const orderStatus: 'SUCCESS' | 'PENDING' = isPending ? 'PENDING' : 'SUCCESS';

      return {
        success: true,
        providerOrderId: String(providerOrderId),
        status: orderStatus,
        message: json?.message || `Order processed by JLASTORE. Status: ${json?.status || 'success'}.`,
        rawData: json,
      };
    } catch (err: any) {
      this.logger.error(`JLASTORE Order Exception: ${err.message}`);
      if (err.name === 'AbortError') {
        // Important specification requirement:
        // Do not automatically retry paid orders with a new reference after an uncertain timeout. Reconcile the original order first.
        return {
          success: false,
          status: 'PENDING',
          message:
            'JLASTORE timeout reached. Retaining original order reference for reconciliation without duplicate re-ordering.',
        };
      }
      return {
        success: false,
        status: 'FAILED',
        message: err.message || 'Network communication error with JLASTORE API',
      };
    }
  }

  private simulateTopupOrder(request: ProviderOrderRequest): ProviderOrderResponse {
    this.logger.log(
      `[SIMULATION] JLASTORE order placed: ${request.partnerOrderId} (Item: ${request.productCode})`,
    );
    return {
      success: true,
      providerOrderId: `JLA-SIM-${Date.now()}`,
      status: 'PENDING',
      message: 'Simulated JLASTORE order accepted (Processing)',
      rawData: {
        status: true,
        message: 'Order accepted by JLASTORE simulation',
        reference: request.partnerOrderId,
      },
    };
  }
}


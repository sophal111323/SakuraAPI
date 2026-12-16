import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';

export interface OrderCallbackPayload {
  event: 'order.update' | 'order.success' | 'order.failed';
  order_id: string;
  reseller_order_id: string | null;
  status: string;
  game: string;
  game_code: string;
  product: string;
  product_code: string;
  player_id: string;
  server_id: string | null;
  amount: string;
  currency: string;
  voucher_code?: string;
  code?: string;
  failure_reason: string | null;
  timestamp: string;
}

function extractVoucherCode(data: any): string | null {
  if (!data) return null;
  if (typeof data === 'string') return data;
  const direct =
    data.code ||
    data.voucher ||
    data.voucher_code ||
    data.voucherCode ||
    data.pin ||
    data.serial ||
    data.card_code ||
    data.cardCode ||
    data.gift_code ||
    data.giftCode ||
    data.card ||
    data.item_code;
  if (direct) {
    if (typeof direct === 'string') return direct;
    if (typeof direct === 'object' && direct.code) return direct.code;
  }
  if (data.data) {
    const nested = extractVoucherCode(data.data);
    if (nested) return nested;
  }
  if (data.sync_result) {
    const nestedSync = extractVoucherCode(data.sync_result);
    if (nestedSync) return nestedSync;
  }
  if (Array.isArray(data) && data.length > 0) {
    return extractVoucherCode(data[0]);
  }
  return null;
}

@Injectable()
export class ResellerCallbackService {
  private readonly logger = new Logger(ResellerCallbackService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Dispatches a webhook callback to the reseller when an order reaches a final state
   */
  async dispatchOrderCallback(orderId: string): Promise<boolean> {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: {
          reseller: true,
          game: true,
          product: true,
        },
      });

      if (!order) {
        this.logger.warn(`⚠️ Cannot dispatch callback: Order ${orderId} not found`);
        return false;
      }

      // Priority: 1. Order-level custom callback_url, 2. Reseller-level configured webhookUrl
      const targetUrl = order.callbackUrl || order.reseller.webhookUrl;

      if (!targetUrl) {
        // No webhook URL configured by reseller; nothing to do
        return false;
      }

      const eventType: OrderCallbackPayload['event'] =
        order.status === 'SUCCESS'
          ? 'order.success'
          : order.status === 'FAILED'
          ? 'order.failed'
          : 'order.update';

      const voucherCode = extractVoucherCode(order.providerResponse);

      const payload: OrderCallbackPayload = {
        event: eventType,
        order_id: order.orderNumber,
        reseller_order_id: order.resellerOrderId,
        status: order.status,
        player_id: order.playerId,
        product: order.product.name,
        amount: Number(order.amount).toFixed(2),
        game: order.game.name,
        game_code: order.game.code,
        product_code: order.product.code,
        server_id: order.serverId,
        currency: 'USD',
        voucher_code: voucherCode || undefined,
        code: voucherCode || undefined,
        failure_reason: order.failureReason,
        timestamp: new Date().toISOString(),
      };

      const rawBody = JSON.stringify(payload);
      const secret = order.reseller.webhookSecret;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'SakuraAPI-Callback/1.0',
      };

      if (secret) {
        const signature = crypto
          .createHmac('sha256', secret)
          .update(rawBody)
          .digest('hex');
        headers['X-Sakura-Signature'] = `sha256=${signature}`;
      }

      this.logger.log(
        `🚀 Dispatching Reseller Callback for order ${order.orderNumber} -> ${targetUrl} (Status: ${order.status})`,
      );

      // Execute HTTP POST with 10s timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      let deliverySuccess = false;
      let statusCode = 0;
      let errorMsg: string | null = null;

      try {
        const response = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: rawBody,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        statusCode = response.status;
        deliverySuccess = response.ok;

        if (response.ok) {
          this.logger.log(
            `✓ Successfully delivered callback for order ${order.orderNumber} (HTTP ${response.status})`,
          );
        } else {
          errorMsg = `Reseller webhook endpoint returned HTTP ${response.status}`;
          this.logger.warn(`⚠️ Callback delivery warning for ${order.orderNumber}: ${errorMsg}`);
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        errorMsg = err.name === 'AbortError' ? 'Callback endpoint timed out after 10s' : err.message;
        this.logger.error(`❌ Callback delivery error for ${order.orderNumber}: ${errorMsg}`);
      }

      // Update Order Callback metadata asynchronously
      await this.prisma.order
        .update({
          where: { id: order.id },
          data: {
            callbackStatus: deliverySuccess ? 'DELIVERED' : 'FAILED',
            callbackAttempts: { increment: 1 },
            callbackLastSentAt: new Date(),
          },
        })
        .catch((e) => this.logger.warn(`Failed to update callback metadata: ${e.message}`));

      return deliverySuccess;
    } catch (err: any) {
      this.logger.error(`Error in dispatchOrderCallback: ${err.message}`);
      return false;
    }
  }

  /**
   * Sends a test ping to verify reseller webhook integration
   */
  async sendTestPing(
    targetUrl: string,
    secret?: string | null,
  ): Promise<{ success: boolean; statusCode?: number; message: string; responseBody?: string }> {
    try {
      const payload = {
        event: 'test.ping',
        message: 'SakuraAPI Webhook ping test successful!',
        timestamp: new Date().toISOString(),
      };

      const rawBody = JSON.stringify(payload);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'SakuraAPI-Callback/1.0',
      };

      if (secret) {
        const signature = crypto
          .createHmac('sha256', secret)
          .update(rawBody)
          .digest('hex');
        headers['X-Sakura-Signature'] = `sha256=${signature}`;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: rawBody,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const text = await response.text().catch(() => '');

      return {
        success: response.ok,
        statusCode: response.status,
        message: response.ok
          ? `Webhook ping delivered successfully (HTTP ${response.status})`
          : `Webhook responded with HTTP ${response.status}`,
        responseBody: text.slice(0, 500),
      };
    } catch (err: any) {
      const msg = err.name === 'AbortError' ? 'Webhook endpoint connection timed out (10s)' : err.message;
      return {
        success: false,
        message: `Network error: ${msg}`,
      };
    }
  }
}


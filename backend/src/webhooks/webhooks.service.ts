import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { ResellerCallbackService } from './reseller-callback.service';
import { NotificationsService } from '../notifications/notifications.service';
import { formatOrderNotification } from '../notifications/templates/notification-templates';
import { OrderStatus, NotificationCategory } from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly balanceService: BalanceService,
    private readonly resellerCallbackService: ResellerCallbackService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Handles incoming FrozenYuki Webhook callbacks
   * Signature Header: X-FrozenYuki-Signature: sha256=HMAC_SHA256(secret, rawBody)
   */
  async handleFrozenYukiWebhook(
    signature: string | undefined,
    rawBody: any,
    body: any,
  ) {
    this.logger.log(`📥 Received FrozenYuki Webhook: ${JSON.stringify(body)}`);

    const secret = this.configService.get<string>('FROZENYUKI_WEBHOOK_SECRET');

    // Verify HMAC signature if secret is configured
    if (secret && secret !== 'your_frozenyuki_webhook_secret_here') {
      if (!signature) {
        this.logger.warn('⚠️ Webhook rejected: missing X-FrozenYuki-Signature header');
        throw new UnauthorizedException('Missing X-FrozenYuki-Signature header');
      }

      const bodyPayload =
        typeof rawBody === 'string'
          ? rawBody
          : rawBody instanceof Buffer
          ? rawBody.toString('utf-8')
          : JSON.stringify(body);

      const expectedSigHex =
        crypto.createHmac('sha256', secret).update(bodyPayload).digest('hex');
      const expectedSig = 'sha256=' + expectedSigHex;

      if (signature !== expectedSig && signature !== expectedSigHex) {
        this.logger.warn(`⚠️ Webhook rejected: signature mismatch. Got: ${signature}`);
        throw new UnauthorizedException('Invalid X-FrozenYuki-Signature');
      }
    }

    const ref =
      body.ref ||
      body.refid ||
      body.reference ||
      body.order_id ||
      body.orderId ||
      body.partnerOrderId ||
      body.partner_order_id ||
      body.idempotency_key ||
      body.id ||
      body.ref_id;
    if (!ref) {
      return { ok: false, msg: 'Missing order reference in callback' };
    }

    // Match callback to the saved provider reference or SakuraAPI order number
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [
          { providerOrderId: String(ref) },
          { orderNumber: String(ref) },
          { resellerOrderId: String(ref) },
          { id: String(ref) },
        ],
      },
      include: {
        product: {
          include: {
            game: true,
          },
        },
        reseller: true,
      },
    });

    if (!order) {
      this.logger.warn(`⚠️ Webhook received for unknown reference: ${ref}`);
      return { ok: false, msg: 'Order not found for reference', ref };
    }

    // Prevent duplicate callback processing if already finalized
    if (
      order.status === OrderStatus.SUCCESS ||
      order.status === OrderStatus.REFUNDED ||
      (order.status === OrderStatus.FAILED && order.failureReason?.includes('webhook'))
    ) {
      this.logger.log(`✓ Order ${order.orderNumber} already finalized as ${order.status}. Skipping.`);
      return {
        ok: true,
        msg: 'Order already finalized',
        status: order.status,
        ref,
      };
    }

    const statusStr = (body.status || body.event || '').toLowerCase();
    const isSuccess =
      statusStr === 'success' ||
      statusStr === 'completed' ||
      statusStr === 'done' ||
      statusStr === 'order.success' ||
      (body.event === 'order.update' && String(body.status).toLowerCase() === 'success');
    const isFailed =
      statusStr === 'failed' ||
      statusStr === 'error' ||
      statusStr === 'fail' ||
      statusStr === 'canceled' ||
      statusStr === 'cancelled' ||
      (body.event === 'order.update' && String(body.status).toLowerCase() === 'failed');

    if (isSuccess) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.SUCCESS,
          providerResponse: {
            ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
            webhook_callback: body,
            webhook_timestamp: new Date().toISOString(),
          },
        },
      });

      this.logger.log(`✓ Webhook successfully marked order ${order.orderNumber} as SUCCESS`);

      // Strict Reseller Isolation: edit Telegram alert in place to SUCCESS
      const verifiedName = (order.providerResponse as any)?.verified_username;
      const currentBal = Number(order.reseller?.balance || 0);
      const ordAmt = Number(order.amount);

      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: order.id,
          type: 'SUCCESS',
          orderNumber: order.orderNumber,
          resellerId: order.resellerId,
          gameName: order.product?.game?.name,
          productName: order.product?.name,
          playerId: order.playerId,
          serverZone: order.serverId || undefined,
          amount: ordAmt,
          playerName: verifiedName,
          resellerName: order.reseller?.companyName,
          previousBalance: currentBal + ordAmt,
          newBalance: currentBal,
          createdAt: order.createdAt,
          updatedAt: new Date(),
        })
        .catch((err) => {
          this.logger.warn(`Failed to update webhook success notification for ${order.orderNumber}: ${err.message}`);
        });

      // Fire outbound callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
      });

      return { ok: true, msg: 'Order fulfilled successfully', status: 'SUCCESS', ref };
    } else if (isFailed) {
      // Execute atomic balance refund for failed order
      await this.prisma.$transaction(async (tx) => {
        await this.balanceService.refundBalanceForOrder(
          tx,
          order.resellerId,
          Number(order.amount),
          order.id,
          body.msg || body.message || 'Upstream fulfillment reported failure via webhook',
        );

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.FAILED,
            failureReason: body.msg || body.message || 'Fulfillment failed via FrozenYuki webhook',
            providerResponse: {
              ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
              webhook_callback: body,
              webhook_timestamp: new Date().toISOString(),
            },
          },
        });
      });

      this.logger.log(`✓ Webhook refunded and marked order ${order.orderNumber} as FAILED`);

      // Strict Reseller Isolation: edit Telegram alert in place to REFUNDED
      const verifiedName = (order.providerResponse as any)?.verified_username;
      const currentBal = Number(order.reseller?.balance || 0);
      const ordAmt = Number(order.amount);

      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: order.id,
          type: 'REFUNDED',
          orderNumber: order.orderNumber,
          resellerId: order.resellerId,
          gameName: order.product?.game?.name,
          productName: order.product?.name,
          playerId: order.playerId,
          serverZone: order.serverId || undefined,
          amount: ordAmt,
          reason: body.msg || body.message || 'Upstream fulfillment reported failure via webhook',
          playerName: verifiedName,
          resellerName: order.reseller?.companyName,
          previousBalance: currentBal,
          newBalance: currentBal + ordAmt,
          createdAt: order.createdAt,
          updatedAt: new Date(),
        })
        .catch((err) => {
          this.logger.warn(`Failed to update webhook failed notification for ${order.orderNumber}: ${err.message}`);
        });

      // Fire outbound callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
      });

      return { ok: true, msg: 'Order failed and refunded to reseller', status: 'FAILED', ref };
    }

    return {
      ok: true,
      msg: 'Webhook received for processing',
      status: order.status,
      ref,
    };
  }

  /**
   * Handles webhook or status callbacks from JLASTORE
   */
  async handleJlaWebhook(body: any) {
    this.logger.log(`📥 Received JLASTORE Callback: ${JSON.stringify(body)}`);

    const ref =
      body?.reference ||
      body?.partner_order_id ||
      body?.order_id ||
      body?.ref ||
      body?.refid ||
      body?.data?.reference ||
      body?.data?.order_id;
    if (!ref) {
      return { ok: false, msg: 'Missing reference identifier in JLASTORE payload' };
    }

    const order = await this.prisma.order.findFirst({
      where: {
        OR: [
          { orderNumber: String(ref) },
          { providerOrderId: String(ref) },
          { resellerOrderId: String(ref) },
          { id: String(ref) },
        ],
      },
    });

    if (!order) {
      this.logger.warn(`⚠️ JLASTORE callback received for unknown reference: ${ref}`);
      return { ok: false, msg: 'Order not found for reference', ref };
    }

    // Idempotency: Prevent double processing or double refunds
    if (order.status === OrderStatus.SUCCESS || order.status === OrderStatus.FAILED) {
      this.logger.log(`✓ Order ${order.orderNumber} already finalized as ${order.status}. Skipping.`);
      return {
        ok: true,
        msg: 'Order already finalized',
        status: order.status,
        ref,
      };
    }

    const rawStatus = String(body.status || body.event || body.order_status || body.data?.status || '').toLowerCase();
    const isSuccess = rawStatus === 'success' || rawStatus === 'completed' || rawStatus === 'done';
    const isFailed = rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'canceled' || rawStatus === 'cancelled' || rawStatus === 'rejected';

    if (isSuccess) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.SUCCESS,
          providerResponse: {
            ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
            jla_callback: body,
            jla_timestamp: new Date().toISOString(),
          },
        },
      });

      this.logger.log(`✓ JLASTORE callback marked order ${order.orderNumber} as SUCCESS`);

      // Fire outbound callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
      });

      return { ok: true, msg: 'Order fulfilled successfully', status: 'SUCCESS', ref };
    } else if (isFailed) {
      // Execute atomic balance refund for failed order
      await this.prisma.$transaction(async (tx) => {
        await this.balanceService.refundBalanceForOrder(
          tx,
          order.resellerId,
          Number(order.amount),
          order.id,
          body.message || body.msg || 'JLASTORE callback reported order failure',
        );

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.FAILED,
            failureReason: body.message || body.msg || 'Fulfillment failed via JLASTORE callback',
            providerResponse: {
              ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
              jla_callback: body,
              jla_timestamp: new Date().toISOString(),
            },
          },
        });
      });

      this.logger.log(`✓ JLASTORE callback refunded and marked order ${order.orderNumber} as FAILED`);

      // Fire outbound callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
      });

      return { ok: true, msg: 'Order failed and refunded to reseller', status: 'FAILED', ref };
    }

    return {
      ok: true,
      msg: 'JLASTORE callback received for processing',
      status: order.status,
      ref,
    };
  }
}


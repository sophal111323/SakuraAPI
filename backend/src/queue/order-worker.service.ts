import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { Worker, Job } from 'bullmq';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResellerCallbackService } from '../webhooks/reseller-callback.service';
import { SoraTopupService } from '../provider/soratopup.service';
import { SoraTopupPartnerService } from '../provider/soratopup-partner.service';
import { JlaStoreService } from '../provider/jlastore.service';
import { OrderDispatchJobData } from './interfaces/order-job.interface';
import { ORDERS_QUEUE_NAME } from './order-queue.service';
import { OrderStatus } from '@prisma/client';
import { ProviderOrderResponse } from '../provider/interfaces/provider.interface';

@Injectable()
export class OrderWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderWorkerService.name);
  private worker: Worker<OrderDispatchJobData> | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly prisma: PrismaService,
    private readonly balanceService: BalanceService,
    private readonly notificationsService: NotificationsService,
    private readonly resellerCallbackService: ResellerCallbackService,
    private readonly soraTopupService: SoraTopupService,
    private readonly soraTopupPartnerService: SoraTopupPartnerService,
    private readonly jlaStoreService: JlaStoreService,
  ) {}

  async onModuleInit() {
    try {
      const connection = this.redisService.getConnectionOptions();
      this.worker = new Worker<OrderDispatchJobData>(
        ORDERS_QUEUE_NAME,
        async (job: Job<OrderDispatchJobData>) => {
          return this.processOrderJob(job);
        },
        {
          connection,
          concurrency: 15, // 15 concurrent worker threads for fast parallel FrozenYuki dispatch
          limiter: {
            max: 25, // Max 25 requests per second
            duration: 1000,
          },
        },
      );

      this.worker.on('completed', (job: Job) => {
        this.logger.log(`✓ Worker completed job for order ${job.data?.orderNumber} (Job ID: ${job.id})`);
      });

      this.worker.on('failed', (job: Job | undefined, err: Error) => {
        this.logger.error(`❌ Worker failed job for order ${job?.data?.orderNumber}: ${err.message}`);
      });

      this.logger.log(`✓ BullMQ Order Worker running (concurrency: 15, rate: 25 req/s)`);
    } catch (err: any) {
      this.logger.warn(`⚠️ Failed to start BullMQ Order Worker: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    if (this.worker) {
      await this.worker.close().catch(() => {});
      this.worker = null;
    }
  }

  /**
   * Process a single queued top-up order
   */
  async processOrderJob(job: Job<OrderDispatchJobData>): Promise<void> {
    const data = job.data;
    this.logger.log(`⚙️ Worker processing order: ${data.orderNumber} (Game: ${data.gameCode}, Item: ${data.productCode}, Player: ${data.playerId})`);

    // 1. Dispatch order to selected upstream provider (SoraTopup / JLASTORE)
    let providerResult: ProviderOrderResponse;

    try {
      if (data.provider === 'JLA') {
        this.logger.log(`🌸 Worker dispatching ${data.orderNumber} to JLASTORE`);
        providerResult = await this.jlaStoreService.createTopupOrder({
          gameCode: data.providerGameCode,
          productCode: data.providerProductId,
          playerId: data.playerId,
          serverId: data.serverId || undefined,
          partnerOrderId: data.orderNumber,
        });
      } else if (data.provider === 'SORATOPUP_PARTNER') {
        this.logger.log(`🚀 Worker dispatching ${data.orderNumber} to SoraPartner`);
        providerResult = await this.soraTopupPartnerService.createTopupOrder({
          gameCode: data.providerGameCode,
          productCode: data.providerProductId,
          playerId: data.playerId,
          serverId: data.serverId || undefined,
          partnerOrderId: data.orderNumber,
        });
      } else {
        this.logger.log(`🌸 Worker dispatching ${data.orderNumber} to SoraTopup / FrozenYuki`);
        providerResult = await this.soraTopupService.createTopupOrder({
          gameCode: data.providerGameCode,
          productCode: data.providerProductId,
          playerId: data.playerId,
          serverId: data.serverId || undefined,
          partnerOrderId: data.orderNumber,
        });
      }
    } catch (dispatchErr: any) {
      this.logger.error(`Error in worker provider dispatch for ${data.orderNumber}: ${dispatchErr.message}`);
      // Throw to trigger BullMQ auto-retry if network failed
      throw dispatchErr;
    }

    this.logger.log(`🌸 Upstream response for ${data.orderNumber}: ${providerResult.status} (Ref: ${providerResult.providerOrderId || 'none'})`);

    // For Robux digital gift codes, wait briefly (~2.5s) for instant code generation
    if (data.isRobux && providerResult.status === 'PENDING' && providerResult.providerOrderId) {
      await new Promise((r) => setTimeout(r, 2500));
      const quickCheck = await this.soraTopupService.checkOrderStatus(
        providerResult.providerOrderId,
        true,
      );
      if (quickCheck.status === 'SUCCESS') {
        providerResult.status = 'SUCCESS';
        if (quickCheck.rawData) {
          providerResult.rawData = quickCheck.rawData;
        }
      }
    }

    // 2. Handle Outcome
    if (providerResult.status === 'SUCCESS') {
      await this.prisma.order.update({
        where: { id: data.orderId },
        data: {
          status: OrderStatus.SUCCESS,
          providerOrderId: providerResult.providerOrderId,
          providerResponse: {
            ...(providerResult.rawData || {}),
            verified_username: data.verifiedPlayerName,
          },
        },
      });

      const voucherCode = this.extractVoucherCode(providerResult.rawData);

      // Webhook callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(data.orderId).catch((err) => {
        this.logger.warn(`Failed reseller callback for ${data.orderNumber}: ${err.message}`);
      });

      // Telegram notification (fetch minimal columns only)
      const reseller = await this.prisma.reseller.findUnique({
        where: { id: data.resellerId },
        select: { balance: true, companyName: true },
      });
      const currentBal = Number(reseller?.balance || 0);

      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: data.orderId,
          type: 'SUCCESS',
          orderNumber: data.orderNumber,
          resellerId: data.resellerId,
          gameName: data.gameName,
          productName: data.productName,
          playerId: data.playerId,
          serverZone: data.serverId || undefined,
          amount: data.finalAmount,
          playerName: data.verifiedPlayerName || undefined,
          resellerName: reseller?.companyName || undefined,
          voucherCode: voucherCode || undefined,
          previousBalance: currentBal + data.finalAmount,
          newBalance: currentBal,
          createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
          updatedAt: new Date(),
        })
        .catch(() => {});
    } else if (providerResult.status === 'PENDING') {
      await this.prisma.order.update({
        where: { id: data.orderId },
        data: {
          status: OrderStatus.PROCESSING,
          providerOrderId: providerResult.providerOrderId,
          providerResponse: {
            ...(providerResult.rawData || {}),
            verified_username: data.verifiedPlayerName,
          },
        },
      });

      // Initial Telegram Notification
      const reseller = await this.prisma.reseller.findUnique({ where: { id: data.resellerId } });
      const currentBal = Number(reseller?.balance || 0);

      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: data.orderId,
          type: 'PROCESSING',
          orderNumber: data.orderNumber,
          resellerId: data.resellerId,
          gameName: data.gameName,
          productName: data.productName,
          playerId: data.playerId,
          serverZone: data.serverId || undefined,
          amount: data.finalAmount,
          playerName: data.verifiedPlayerName || undefined,
          resellerName: reseller?.companyName || undefined,
          previousBalance: currentBal + data.finalAmount,
          newBalance: currentBal,
          createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
          updatedAt: new Date(),
        })
        .catch(() => {});
    } else {
      // Status: FAILED -> Refund balance atomically
      await this.prisma.$transaction(async (tx) => {
        await this.balanceService.refundBalanceForOrder(
          tx,
          data.resellerId,
          data.finalAmount,
          data.orderId,
          providerResult.message || 'Upstream provider rejected order fulfillment',
        );

        await tx.order.update({
          where: { id: data.orderId },
          data: {
            status: OrderStatus.FAILED,
            failureReason: providerResult.message || 'Provider order placement failed',
            providerResponse: {
              ...(providerResult.rawData || {}),
              verified_username: data.verifiedPlayerName,
            },
          },
        });
      });

      this.logger.log(`✓ Order ${data.orderNumber} marked FAILED and refunded $${data.finalAmount}`);

      // Webhook callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(data.orderId).catch(() => {});

      // Telegram notification (fetch minimal columns only)
      const reseller = await this.prisma.reseller.findUnique({
        where: { id: data.resellerId },
        select: { balance: true, companyName: true },
      });
      const currentBal = Number(reseller?.balance || 0);

      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: data.orderId,
          type: 'REFUNDED',
          orderNumber: data.orderNumber,
          resellerId: data.resellerId,
          gameName: data.gameName,
          productName: data.productName,
          playerId: data.playerId,
          serverZone: data.serverId || undefined,
          amount: data.finalAmount,
          playerName: data.verifiedPlayerName || undefined,
          resellerName: reseller?.companyName || undefined,
          previousBalance: currentBal - data.finalAmount,
          newBalance: currentBal,
          createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
          updatedAt: new Date(),
        })
        .catch(() => {});
    }
  }

  private extractVoucherCode(data: any): string | null {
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
      const nested = this.extractVoucherCode(data.data);
      if (nested) return nested;
    }
    if (data.sync_result) {
      const nestedSync = this.extractVoucherCode(data.sync_result);
      if (nestedSync) return nestedSync;
    }
    if (Array.isArray(data) && data.length > 0) {
      return this.extractVoucherCode(data[0]);
    }
    return null;
  }
}

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SoraTopupService } from '../provider/soratopup.service';
import { SoraTopupPartnerService } from '../provider/soratopup-partner.service';
import { JlaStoreService } from '../provider/jlastore.service';
import { ProviderOrderResponse } from '../provider/interfaces/provider.interface';
import { executeProviderRoutes, resolveProductRoutes } from '../provider/bundle-dispatch.helper';
import { Bay2GameService } from '../provider/bay2game.service';
import { BalanceService } from '../balance/balance.service';
import { ResellerCallbackService } from '../webhooks/reseller-callback.service';
import { NotificationsService } from '../notifications/notifications.service';
import { formatOrderNotification } from '../notifications/templates/notification-templates';
import { RedisService } from '../redis/redis.service';
import { OrderQueueService } from '../queue/order-queue.service';
import { OrderQueryDto } from './dto/order-query.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderStatus, Prisma, NotificationCategory } from '@prisma/client';

@Injectable()
export class OrdersService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OrdersService.name);
  private pollingTimer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly soraTopupService: SoraTopupService,
    private readonly soraTopupPartnerService: SoraTopupPartnerService,
    private readonly jlaStoreService: JlaStoreService,
    private readonly balanceService: BalanceService,
    private readonly bay2gameService: Bay2GameService,
    private readonly resellerCallbackService: ResellerCallbackService,
    private readonly notificationsService: NotificationsService,
    private readonly redisService: RedisService,
    private readonly orderQueueService: OrderQueueService,
  ) {}

  onApplicationBootstrap() {
    this.startPendingOrdersPolling();
  }

  onApplicationShutdown() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  startPendingOrdersPolling() {
    this.logger.log('🌸 Starting automated order fulfillment sync background poller (5s interval)...');
    this.pollingTimer = setInterval(async () => {
      if (this.isPolling) return;
      this.isPolling = true;
      try {
        await this.syncPendingOrders();
      } catch (err: any) {
        this.logger.error(`Error in automated order sync poller: ${err.message}`);
      } finally {
        this.isPolling = false;
      }
    }, 5000);
  }

  /**
   * Normalizes game aliases to standard SakuraAPI database game codes
   */
  normalizeGameCode(code: string): string {
    const c = (code || '').toLowerCase().trim().replace(/[_\s]/g, '-');
    const map: Record<string, string> = {
      'mlbb': 'mobile-legends',
      'ml': 'mobile-legends',
      'mobile_legends': 'mobile-legends',
      'mobilelegends': 'mobile-legends',
      'mobile-legends': 'mobile-legends',
      'fflikes': 'free-fire-likes',
      'ff-likes': 'free-fire-likes',
      'freefirelikes': 'free-fire-likes',
      'free-fire-likes': 'free-fire-likes',
      'freefire-likes': 'free-fire-likes',
      'freefire': 'free-fire',
      'free_fire': 'free-fire',
      'free-fire': 'free-fire',
      'ff': 'free-fire',
      'pubg': 'pubg-mobile',
      'pubgm': 'pubg-mobile',
      'pubg_mobile': 'pubg-mobile',
      'pubg-mobile': 'pubg-mobile',
      'genshin': 'genshin-impact',
      'genshin_impact': 'genshin-impact',
      'genshin-impact': 'genshin-impact',
      'gi': 'genshin-impact',
      'hok': 'honor-of-kings',
      'honor_of_kings': 'honor-of-kings',
      'honor-of-kings': 'honor-of-kings',
      'valorant': 'valorant',
      'roblox': 'roblox',
      'robux': 'roblox',
    };
    return map[c] || c;
  }

  private extractVoucherCode(data: any): string | null {
    if (!data) return null;
    if (typeof data === 'string') return data;

    // Check direct properties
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

    // Check nested in .data
    if (data.data) {
      const nested = this.extractVoucherCode(data.data);
      if (nested) return nested;
    }

    // Check sync_result if exists
    if (data.sync_result) {
      const nestedSync = this.extractVoucherCode(data.sync_result);
      if (nestedSync) return nestedSync;
    }

    // Check if data is array
    if (Array.isArray(data) && data.length > 0) {
      return this.extractVoucherCode(data[0]);
    }

    return null;
  }

  /**
   * Reseller automated order creation flow with atomic balance ledger,
   * exhaustive pre-validations (Game, Item, Player, Balance), & SoraTopup dispatch
   */
  async createOrder(resellerId: string, dto: CreateOrderDto, ipAddress?: string) {
    const rawGame = (dto.game || '').trim();
    const rawProduct = (dto.product || dto.product_code || '').trim();
    let cleanPlayerId = (dto.player_id || dto.userid || '').trim();
    const cleanServerId = (dto.server_id || dto.serverid) ? (dto.server_id || dto.serverid)!.trim() : null;
    const cleanResellerOrderId = dto.reseller_order_id ? dto.reseller_order_id.trim() : null;

    // 1. Strict Game Code & Codegame Validation
    if (!rawGame) {
      throw new BadRequestException({
        code: 'MISSING_GAME',
        message: 'Game code identifier is required',
        field: 'game',
      });
    }

    const normalizedGameCode = this.normalizeGameCode(rawGame);
    const game = await this.prisma.game.findFirst({
      where: {
        OR: [
          { code: normalizedGameCode },
          { code: rawGame.toLowerCase() },
          { id: rawGame },
        ],
      },
    });

    if (!game || game.status !== 'ACTIVE') {
      throw new BadRequestException(`Game '${dto.game}' is invalid or inactive`);
    }

    const isRobux =
      game.code === 'roblox' ||
      game.code === 'robux' ||
      game.providerGameCode === 'robux';

    // 2. Strict Player ID & Server ID Format Validation
    if (!cleanPlayerId && isRobux) {
      cleanPlayerId = 'REDEEM-CODE';
    } else if (!cleanPlayerId || cleanPlayerId.length < 3 || cleanPlayerId.length > 64) {
      throw new BadRequestException({
        code: 'INVALID_PLAYER_ID',
        message: 'Player ID (User ID) is required and must be between 3 and 64 characters',
        field: 'player_id',
      });
    }

    if (game.requiresServerId && !cleanServerId) {
      throw new BadRequestException(
        `Game '${game.name}' requires '${game.serverIdLabel || 'Server ID'}'`,
      );
    }

    // 3. Strict Product / Item ID Validation & Stock Status
    if (!rawProduct) {
      throw new BadRequestException({
        code: 'MISSING_PRODUCT',
        message: 'Product item identifier is required',
        field: 'product',
      });
    }

    const cleanProductLower = rawProduct.toLowerCase();
    const product = await this.prisma.product.findFirst({
      where: {
        gameId: game.id,
        OR: [
          { code: cleanProductLower },
          { code: cleanProductLower.replace(/_/g, '-') },
          { code: cleanProductLower.replace(/-/g, '_') },
          { providerProductId: cleanProductLower },
          { id: rawProduct },
        ],
      },
    });

    if (!product || product.status !== 'AVAILABLE') {
      throw new BadRequestException(`Product '${dto.product}' is invalid or out of stock`);
    }

    // 4. Idempotency Check (Prevent duplicate charges on network retries)
    if (cleanResellerOrderId) {
      const existing = await this.prisma.order.findUnique({
        where: {
          resellerId_resellerOrderId: {
            resellerId,
            resellerOrderId: cleanResellerOrderId,
          },
        },
      });

      if (existing) {
        throw new ConflictException(
          `Duplicate order: reseller_order_id '${dto.reseller_order_id}' has already been processed`,
        );
      }
    }

    // 5. Strict Reseller Account Status & Final Pricing Calculation
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
    });

    if (!reseller || reseller.status !== 'ACTIVE') {
      throw new BadRequestException({
        code: 'RESELLER_INACTIVE',
        message: 'Reseller account is not active or suspended',
      });
    }

    const markupPct = Number(reseller.markupPercentage) || 0;
    const fixedMarkup = Number(reseller.fixedMarkup) || 0;
    const basePrice = Number(product.resellerPrice);
    const finalAmount = Number((basePrice * (1 + markupPct / 100) + fixedMarkup).toFixed(4));
    const currentBalance = Number(reseller.balance);

    // 6. Pre-flight Balance Verification (Check before deducting or calling provider stock)
    if (currentBalance < finalAmount) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_BALANCE',
        message: `Insufficient balance to complete top-up order. Order total is $${finalAmount.toFixed(2)} ${reseller.currency}, but your available balance is $${currentBalance.toFixed(2)} ${reseller.currency}. Please deposit funds via KHQR.`,
        requiredAmount: finalAmount.toFixed(2),
        currentBalance: currentBalance.toFixed(2),
        shortage: (finalAmount - currentBalance).toFixed(2),
        currency: reseller.currency,
      });
    }

    // 7. Pre-flight Target Player Account Verification (Prevents sending orders to non-existent IDs)
    let verifiedPlayerName: string | null = null;
    if (!isRobux) {
      try {
        const idCheck = await this.bay2gameService.checkId(
          game.code,
          cleanPlayerId,
          cleanServerId || undefined,
        );

        // If validator explicitly confirmed player ID does NOT exist on game server
        if (
          idCheck &&
          idCheck.valid === false &&
          idCheck.message &&
          !idCheck.message.toLowerCase().includes('timeout') &&
          !idCheck.message.toLowerCase().includes('gateway') &&
          !idCheck.message.toLowerCase().includes('whitelist') &&
          !idCheck.message.toLowerCase().includes('ip') &&
          !idCheck.message.toLowerCase().includes('invalid game') &&
          !idCheck.message.toLowerCase().includes('game code') &&
          !idCheck.message.toLowerCase().includes('game is inactive') &&
          !idCheck.message.toLowerCase().includes('not supported')
        ) {
          throw new BadRequestException({
            code: 'PLAYER_VERIFICATION_FAILED',
            message: `Player ID '${cleanPlayerId}'${cleanServerId ? ' (Zone ' + cleanServerId + ')' : ''} was verified as INVALID or NOT FOUND for ${game.name}. Order rejected to protect your balance.`,
            details: idCheck.message,
          });
        }

        if (idCheck?.valid && idCheck.username) {
          verifiedPlayerName = idCheck.username;
          this.logger.log(`✓ Verified target player: ${verifiedPlayerName} (${cleanPlayerId})`);
        }
      } catch (err: any) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        this.logger.warn(`⚠️ Pre-order player ID validation warning: ${err.message}`);
      }
    }

    // 8. Generate Unique SakuraAPI Order Number
    const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.floor(100000 + Math.random() * 900000);
    const orderNumber = `SK-${datePrefix}-${randSuffix}`;

    // 9. Step 1: Transactionally create initial PENDING order and deduct balance
    const createdOrder = await this.prisma.$transaction(async (tx) => {
      // Determine target provider: product level setting takes priority over game default
      const selectedProvider = (product.provider || game.provider || 'FROZENYUKI').toUpperCase();

      // Create order first
      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          resellerId,
          resellerOrderId: cleanResellerOrderId,
          gameId: game.id,
          productId: product.id,
          provider: selectedProvider,
          playerId: cleanPlayerId,
          serverId: cleanServerId,
          amount: finalAmount,
          providerPrice: product.providerPrice,
          status: OrderStatus.PENDING,
          providerResponse: verifiedPlayerName ? { verified_username: verifiedPlayerName } : {},
          ipAddress,
          callbackUrl: dto.callback_url?.trim() || reseller.webhookUrl || null,
        },
        include: {
          game: true,
          product: true,
        },
      });

      // Deduct balance atomically and link to newOrder.id
      await this.balanceService.deductBalanceForOrder(
        tx,
        resellerId,
        finalAmount,
        newOrder.id,
        `Top-up for ${game.name} - ${product.name}${verifiedPlayerName ? ` (${verifiedPlayerName})` : ''} [${orderNumber}]`,
      );

      return newOrder;
    });

    this.logger.log(`🌸 Created verified order ${createdOrder.orderNumber} for reseller ${resellerId} (Provider: ${createdOrder.provider})`);

    // 10. Step 2: Dispatch order to upstream provider stock API (FrozenYuki, JLASTORE, or SoraPartner)
    const providerGameCode =
      product.providerGameCode?.trim() || game.providerGameCode?.trim() || game.code;
    const providerProductCode = product.providerProductId?.trim() || product.code;

    // Fast-path: Enqueue to BullMQ for asynchronous worker fulfillment (< 30ms response)
    if (!isRobux && this.orderQueueService.isReady()) {
      await this.orderQueueService.addOrderDispatchJob({
        orderId: createdOrder.id,
        orderNumber: createdOrder.orderNumber,
        resellerId,
        resellerOrderId: createdOrder.resellerOrderId,
        gameId: game.id,
        gameCode: game.code,
        gameName: game.name,
        providerGameCode,
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        providerProductId: providerProductCode,
        provider: createdOrder.provider,
        providerRoutes: (product as any).providerRoutes || null,
        playerId: cleanPlayerId,
        serverId: cleanServerId,
        finalAmount,
        currentBalance,
        verifiedPlayerName,
        isRobux: false,
        callbackUrl: createdOrder.callbackUrl,
        createdAt: createdOrder.createdAt.toISOString(),
      });

      return {
        order_id: createdOrder.orderNumber,
        reseller_order_id: createdOrder.resellerOrderId,
        status: 'PROCESSING',
        game: game.name,
        product: product.name,
        player_id: createdOrder.playerId,
        player_name: verifiedPlayerName,
        server_id: createdOrder.serverId,
        amount: finalAmount.toFixed(2),
        currency: 'USD',
        message: 'Order created and queued for automated fulfillment',
        queued: true,
        created_at: createdOrder.createdAt,
      };
    }

    const routes = resolveProductRoutes({
      providerRoutes: (product as any).providerRoutes,
      defaultProvider: createdOrder.provider,
      defaultGameCode: providerGameCode,
      defaultProductCode: providerProductCode,
    });

    this.logger.log(
      `🌸 Dispatching order ${createdOrder.orderNumber} (${routes.length > 1 ? `BUNDLE ×${routes.length}` : routes[0].provider})`,
    );

    const providerResult: ProviderOrderResponse = await executeProviderRoutes({
      routes,
      playerId: cleanPlayerId,
      serverId: cleanServerId || undefined,
      orderNumber: createdOrder.orderNumber,
      services: {
        soraTopupService: this.soraTopupService,
        soraTopupPartnerService: this.soraTopupPartnerService,
        jlaStoreService: this.jlaStoreService,
      },
      logger: this.logger,
    });

    this.logger.log(`🌸 Provider [${createdOrder.provider}] response for ${createdOrder.orderNumber}: ${providerResult.status}`);

    // For Robux / digital gift codes, wait briefly (~2.5s) for upstream code generation so reseller receives the code immediately in initial response
    if (isRobux && providerResult.status === 'PENDING' && providerResult.providerOrderId) {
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
        this.logger.log(`🌸 Quick check succeeded for ${createdOrder.orderNumber}: code obtained immediately`);
      }
    }

    // 11. Step 3: Handle provider outcome
    if (providerResult.status === 'SUCCESS') {
      await this.prisma.order.update({
        where: { id: createdOrder.id },
        data: {
          status: OrderStatus.SUCCESS,
          providerOrderId: providerResult.providerOrderId,
          providerResponse: {
            ...(providerResult.rawData || {}),
            verified_username: verifiedPlayerName,
          },
        },
      });

      // Dispatch outbound callback to reseller
      this.resellerCallbackService.dispatchOrderCallback(createdOrder.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller: ${err.message}`);
      });

      // Strict Reseller Isolation: deliver Telegram alert to reseller (Quote card)
      const voucherCode = this.extractVoucherCode(providerResult.rawData);
      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: createdOrder.id,
          type: 'SUCCESS',
          orderNumber: createdOrder.orderNumber,
          resellerId,
          gameName: game.name,
          productName: product.name,
          playerId: createdOrder.playerId,
          serverZone: createdOrder.serverId || undefined,
          amount: finalAmount,
          playerName: verifiedPlayerName || undefined,
          resellerName: reseller.companyName || undefined,
          voucherCode: voucherCode || undefined,
          previousBalance: currentBalance,
          newBalance: currentBalance - finalAmount,
          createdAt: createdOrder.createdAt,
          updatedAt: new Date(),
        })
        .catch((err) => {
          this.logger.warn(`Failed to send order notification for ${createdOrder.orderNumber}: ${err.message}`);
        });

      return {
        order_id: createdOrder.orderNumber,
        reseller_order_id: createdOrder.resellerOrderId,
        status: 'SUCCESS',
        game: game.name,
        product: product.name,
        player_id: createdOrder.playerId,
        player_name: verifiedPlayerName,
        server_id: createdOrder.serverId,
        amount: finalAmount.toFixed(2),
        currency: 'USD',
        provider_order_id: providerResult.providerOrderId,
        voucher_code: voucherCode || undefined,
        code: voucherCode || undefined,
        voucher: providerResult.rawData || undefined,
        created_at: createdOrder.createdAt,
      };
    } else if (providerResult.status === 'PENDING') {
      await this.prisma.order.update({
        where: { id: createdOrder.id },
        data: {
          status: OrderStatus.PENDING,
          providerOrderId: providerResult.providerOrderId,
          providerResponse: {
            ...(providerResult.rawData || {}),
            verified_username: verifiedPlayerName,
          },
        },
      });

      // Strict Reseller Isolation: deliver Telegram alert (PROCESSING Quote card)
      const voucherCode = this.extractVoucherCode(providerResult.rawData);
      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: createdOrder.id,
          type: 'PROCESSING',
          orderNumber: createdOrder.orderNumber,
          resellerId,
          gameName: game.name,
          productName: product.name,
          playerId: createdOrder.playerId,
          serverZone: createdOrder.serverId || undefined,
          amount: finalAmount,
          playerName: verifiedPlayerName || undefined,
          resellerName: reseller.companyName || undefined,
          voucherCode: voucherCode || undefined,
          previousBalance: currentBalance,
          newBalance: currentBalance - finalAmount,
          createdAt: createdOrder.createdAt,
        })
        .catch((err) => {
          this.logger.warn(`Failed to send processing notification for ${createdOrder.orderNumber}: ${err.message}`);
        });

      return {
        order_id: createdOrder.orderNumber,
        reseller_order_id: createdOrder.resellerOrderId,
        status: 'PENDING',
        game: game.name,
        product: product.name,
        player_id: createdOrder.playerId,
        player_name: verifiedPlayerName,
        server_id: createdOrder.serverId,
        amount: finalAmount.toFixed(2),
        currency: 'USD',
        provider_order_id: providerResult.providerOrderId,
        voucher_code: voucherCode || undefined,
        code: voucherCode || undefined,
        message: 'Order received and is processing by upstream provider',
        created_at: createdOrder.createdAt,
      };
    } else {
      // FAILED: Execute automatic zero-loss balance refund
      this.logger.warn(`⚠️ SoraTopup failed for ${createdOrder.orderNumber}. Processing refund.`);

      await this.prisma.$transaction(async (tx) => {
        await this.balanceService.refundBalanceForOrder(
          tx,
          resellerId,
          finalAmount,
          createdOrder.id,
          providerResult.message || 'Upstream provider fulfillment failed',
        );

        await tx.order.update({
          where: { id: createdOrder.id },
          data: {
            status: OrderStatus.FAILED,
            failureReason: providerResult.message || 'Upstream provider failure',
            providerResponse: {
              ...(providerResult.rawData || {}),
              verified_username: verifiedPlayerName,
            },
          },
        });
      });

      // Dispatch outbound callback to reseller for failed order
      this.resellerCallbackService.dispatchOrderCallback(createdOrder.id).catch((err) => {
        this.logger.warn(`Failed outbound callback to reseller: ${err.message}`);
      });

      // Strict Reseller Isolation: deliver Telegram alert (REFUNDED Quote card)
      this.notificationsService
        .sendOrUpdateOrderNotification({
          orderId: createdOrder.id,
          type: 'REFUNDED',
          orderNumber: createdOrder.orderNumber,
          resellerId,
          gameName: game.name,
          productName: product.name,
          playerId: createdOrder.playerId,
          serverZone: createdOrder.serverId || undefined,
          amount: finalAmount,
          reason: providerResult.message || 'Provider top-up rejected',
          playerName: verifiedPlayerName || undefined,
          resellerName: reseller.companyName || undefined,
          previousBalance: currentBalance - finalAmount,
          newBalance: currentBalance,
          createdAt: createdOrder.createdAt,
          updatedAt: new Date(),
        })
        .catch((err) => {
          this.logger.warn(`Failed to send failed notification for ${createdOrder.orderNumber}: ${err.message}`);
        });

      return {
        order_id: createdOrder.orderNumber,
        reseller_order_id: createdOrder.resellerOrderId,
        status: 'FAILED',
        error: providerResult.message || 'Game top-up fulfillment failed',
        refunded: true,
        amount: finalAmount.toFixed(2),
        currency: 'USD',
        created_at: createdOrder.createdAt,
      };
    }
  }

  /**
   * Sync and verify status of pending orders with Upstream Providers (SoraTopup / JLASTORE)
   */
  async getQueueStats() {
    return this.orderQueueService.getQueueStats();
  }

  async syncPendingOrders() {
    const pendingOrders = await this.prisma.order.findMany({
      where: {
        status: { in: [OrderStatus.PENDING, OrderStatus.PROCESSING] },
        providerOrderId: { not: null },
      },
      include: {
        product: {
          include: {
            game: true,
          },
        },
        reseller: true,
      },
      take: 100,
      orderBy: { createdAt: 'desc' },
    });

    if (pendingOrders.length === 0) {
      return { syncedCount: 0, details: [] };
    }

    const results = [];
    const now = Date.now();

    for (const order of pendingOrders) {
      try {
        // Allow at least 3 seconds after creation before polling upstream
        const orderAgeMs = now - new Date(order.createdAt).getTime();
        if (orderAgeMs < 3000) {
          continue;
        }

        // 1. Check if provider response already recorded a successful fulfillment (e.g. from JLASTORE instant confirmation)
        const resp: any = order.providerResponse;
        const respStatus = String(resp?.status || resp?.event || '').toLowerCase();
        if (respStatus === 'success' || respStatus === 'completed' || respStatus === 'done') {
          await this.prisma.order.update({
            where: { id: order.id },
            data: { status: OrderStatus.SUCCESS },
          });
          results.push({ orderId: order.orderNumber, status: 'SUCCESS', provider: order.provider });
          this.logger.log(`✓ Status sync: updated order ${order.orderNumber} to SUCCESS based on provider response`);

          // Strict Reseller Isolation: edit Telegram alert in place to SUCCESS
          const verifiedName = (order.providerResponse as any)?.verified_username;
          const currentBal = Number(order.reseller?.balance || 0);
          const ordAmt = Number(order.amount);
          const voucherCode = this.extractVoucherCode(order.providerResponse);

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
              voucherCode: voucherCode || undefined,
              previousBalance: currentBal + ordAmt,
              newBalance: currentBal,
              createdAt: order.createdAt,
              updatedAt: new Date(),
            })
            .catch(() => {});

          // Outbound callback to reseller
          this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
            this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
          });
          continue;
        }

        // 2. Multi-Call Bundle or Single Provider Order Status Check
        if (resp?.isBundle && Array.isArray(resp?.bundleSteps)) {
          const steps = [...resp.bundleSteps];
          for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            if (step.status !== 'PENDING' || !step.providerOrderId) continue;
            if (step.provider === 'SORATOPUP_PARTNER') {
              const stepCheck = await this.soraTopupPartnerService.checkOrderStatus(step.providerOrderId);
              steps[i] = { ...step, status: stepCheck.status, message: stepCheck.message };
            } else if (step.provider !== 'JLA') {
              const stepCheck = await this.soraTopupService.checkOrderStatus(step.providerOrderId, false);
              steps[i] = { ...step, status: stepCheck.status, message: stepCheck.message };
            }
          }
          const anyPending = steps.some((s) => s.status === 'PENDING');
          const firstFailed = steps.find((s) => s.status === 'FAILED');
          if (!anyPending && !firstFailed) {
            await this.prisma.order.update({
              where: { id: order.id },
              data: { status: OrderStatus.SUCCESS, providerResponse: { ...resp, bundleSteps: steps, sync_at: new Date().toISOString() } },
            });
            results.push({ orderId: order.orderNumber, status: 'SUCCESS', provider: 'BUNDLE' });
            this.notifyOrderStatusUpdate(order, 'SUCCESS');
            this.resellerCallbackService.dispatchOrderCallback(order.id).catch(() => {});
          } else if (!anyPending && firstFailed) {
            const failReason = `Bundle step ${firstFailed.step} failed: ${firstFailed.message || 'Rejected'}`;
            await this.prisma.$transaction(async (tx) => {
              await this.balanceService.refundBalanceForOrder(
                tx,
                order.resellerId,
                Number(order.amount),
                order.id,
                failReason,
              );
              await tx.order.update({
                where: { id: order.id },
                data: {
                  status: OrderStatus.FAILED,
                  failureReason: failReason,
                  providerResponse: { ...resp, bundleSteps: steps, sync_at: new Date().toISOString() },
                },
              });
            });
            results.push({ orderId: order.orderNumber, status: 'FAILED_REFUNDED', provider: 'BUNDLE' });
            this.notifyOrderStatusUpdate(order, 'REFUNDED', { reason: failReason });
            this.resellerCallbackService.dispatchOrderCallback(order.id).catch(() => {});
          } else {
            await this.prisma.order.update({
              where: { id: order.id },
              data: { providerResponse: { ...resp, bundleSteps: steps } },
            });
          }
          continue;
        }

        // 3. SoraPartner / SoraTopup (FrozenYuki) Order Status Check
        if (order.providerOrderId && order.provider !== 'JLA') {
          const isRobux = order.product?.game?.code === 'roblox' || order.product?.game?.providerGameCode === 'robux';
          const check =
            order.provider === 'SORATOPUP_PARTNER'
              ? await this.soraTopupPartnerService.checkOrderStatus(order.providerOrderId || order.orderNumber)
              : await this.soraTopupService.checkOrderStatus(order.providerOrderId, isRobux);

          if (check.status === 'SUCCESS') {
            await this.prisma.order.update({
              where: { id: order.id },
              data: {
                status: OrderStatus.SUCCESS,
                providerResponse: {
                  ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
                  sync_result: check.rawData || check,
                  sync_at: new Date().toISOString(),
                },
              },
            });
            results.push({ orderId: order.orderNumber, status: 'SUCCESS', provider: order.provider });
            this.logger.log(`✓ Status sync: updated SoraTopup order ${order.orderNumber} (${order.providerOrderId}) to SUCCESS`);

            // Strict Reseller Isolation: edit Telegram alert in place to SUCCESS
            const voucherCode = this.extractVoucherCode(check.rawData) || this.extractVoucherCode(order.providerResponse);
            this.notifyOrderStatusUpdate(order, 'SUCCESS', { voucherCode: voucherCode || undefined });

            // Outbound callback to reseller
            this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
              this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
            });
          } else if (check.status === 'FAILED') {
            // Refund
            await this.prisma.$transaction(async (tx) => {
              await this.balanceService.refundBalanceForOrder(
                tx,
                order.resellerId,
                Number(order.amount),
                order.id,
                check.message || 'Status sync marked failed by upstream provider',
              );
              await tx.order.update({
                where: { id: order.id },
                data: {
                  status: OrderStatus.FAILED,
                  failureReason: check.message || 'Failed upon status sync',
                  providerResponse: {
                    ...(typeof order.providerResponse === 'object' && order.providerResponse ? order.providerResponse : {}),
                    sync_result: check.rawData || check,
                    sync_at: new Date().toISOString(),
                  },
                },
              });
            });
            results.push({ orderId: order.orderNumber, status: 'FAILED_REFUNDED', provider: order.provider });
            this.logger.log(`✓ Status sync: refunded and updated order ${order.orderNumber} to FAILED`);

            // Strict Reseller Isolation: edit Telegram alert in place to REFUNDED
            this.notifyOrderStatusUpdate(order, 'REFUNDED', {
              reason: check.message || 'Upstream provider rejected fulfillment',
            });

            // Outbound callback to reseller
            this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
              this.logger.warn(`Failed outbound callback to reseller for ${order.orderNumber}: ${err.message}`);
            });
          }
        }
      } catch (err: any) {
        this.logger.error(`Error syncing order ${order.orderNumber}: ${err.message}`);
      }
    }

    return {
      syncedCount: results.length,
      details: results,
    };
  }

  async getResellerOrders(resellerId: string, query: OrderQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      resellerId,
    };

    if (query.status) {
      where.status = query.status;
    }

    if (query.product && query.product !== 'ALL') {
      const p = query.product.trim();
      where.product = {
        OR: [
          { name: { equals: p, mode: 'insensitive' } },
          { code: { equals: p, mode: 'insensitive' } },
        ],
      };
    }

    if (query.game && query.game !== 'ALL') {
      const g = query.game.trim();
      where.game = {
        OR: [
          { name: { equals: g, mode: 'insensitive' } },
          { code: { equals: g, mode: 'insensitive' } },
        ],
      };
    }

    if (query.dateRange && query.dateRange !== 'all') {
      const now = new Date();
      if (query.dateRange === 'today') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        where.createdAt = { gte: start };
      } else if (query.dateRange === 'yesterday') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
        where.createdAt = { gte: start, lte: end };
      } else if (query.dateRange === '7days') {
        const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        where.createdAt = { gte: start };
      } else if (query.dateRange === '30days') {
        const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        where.createdAt = { gte: start };
      }
    } else if (query.startDate || query.endDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (query.startDate) dateFilter.gte = new Date(query.startDate);
      if (query.endDate) {
        const end = new Date(query.endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
      where.createdAt = dateFilter;
    }

    if (query.search) {
      const s = query.search.trim();
      where.OR = [
        { orderNumber: { contains: s, mode: 'insensitive' } },
        { resellerOrderId: { contains: s, mode: 'insensitive' } },
        { playerId: { contains: s, mode: 'insensitive' } },
        { game: { name: { contains: s, mode: 'insensitive' } } },
        { product: { name: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const [total, orders, distinctProducts, filteredAgg] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          game: {
            select: { id: true, name: true, code: true, iconUrl: true },
          },
          product: {
            select: { id: true, name: true, code: true },
          },
        },
      }),
      this.prisma.order.findMany({
        where: { resellerId },
        select: {
          product: { select: { id: true, name: true, code: true } },
          game: { select: { name: true, code: true } },
        },
        distinct: ['productId'],
      }),
      this.prisma.order.aggregate({
        where: { ...where, status: 'SUCCESS' },
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    return {
      items: orders.map((o) => {
        const voucherCode = this.extractVoucherCode(o.providerResponse);
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          resellerOrderId: o.resellerOrderId,
          game: o.game.name,
          gameCode: o.game.code,
          gameIcon: o.game.iconUrl,
          product: o.product.name,
          productCode: o.product.code,
          playerId: o.playerId,
          serverId: o.serverId,
          amount: o.amount.toString(),
          status: o.status,
          voucher_code: voucherCode || undefined,
          code: voucherCode || undefined,
          failureReason: o.failureReason,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
        };
      }),
      packages: distinctProducts.map((d) => ({
        name: d.product.name,
        code: d.product.code,
        game: d.game.name,
        gameCode: d.game.code,
      })),
      filteredMetrics: {
        totalOrders: total,
        successfulOrders: filteredAgg._count.id || 0,
        totalSpent: (filteredAgg._sum.amount || new Prisma.Decimal(0)).toString(),
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getOrderById(orderId: string, resellerId?: string) {
    const where: Prisma.OrderWhereInput = {
      OR: [{ id: orderId }, { orderNumber: orderId }],
    };

    if (resellerId) {
      where.resellerId = resellerId;
    }

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        game: true,
        product: true,
        reseller: {
          include: {
            user: {
              select: { name: true, email: true },
            },
          },
        },
        transactions: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Order '${orderId}' not found`);
    }

    const voucherCode = this.extractVoucherCode(order.providerResponse);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      resellerOrderId: order.resellerOrderId,
      providerOrderId: order.providerOrderId,
      game: {
        id: order.game.id,
        name: order.game.name,
        code: order.game.code,
      },
      product: {
        id: order.product.id,
        name: order.product.name,
        code: order.product.code,
      },
      playerInfo: {
        playerId: order.playerId,
        serverId: order.serverId,
      },
      amount: order.amount.toString(),
      status: order.status,
      voucher_code: voucherCode || undefined,
      code: voucherCode || undefined,
      failureReason: order.failureReason,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      transactions: order.transactions.map((tx) => ({
        id: tx.id,
        transactionNumber: tx.transactionNumber,
        amount: tx.amount.toString(),
        type: tx.type,
        status: tx.status,
        createdAt: tx.createdAt,
      })),
    };
  }

  /**
   * Edit the existing PROCESSING Telegram message in place (or send a new one)
   * when an order transitions to SUCCESS or REFUNDED during status sync.
   */
  private notifyOrderStatusUpdate(
    order: any,
    type: 'SUCCESS' | 'REFUNDED',
    extra?: { voucherCode?: string; reason?: string },
  ) {
    const verifiedName = (order.providerResponse as any)?.verified_username;
    const currentBal = Number(order.reseller?.balance || 0);
    const ordAmt = Number(order.amount);

    this.notificationsService
      .sendOrUpdateOrderNotification({
        orderId: order.id,
        type,
        orderNumber: order.orderNumber,
        resellerId: order.resellerId,
        gameName: order.product?.game?.name,
        productName: order.product?.name,
        playerId: order.playerId,
        serverZone: order.serverId || undefined,
        amount: ordAmt,
        reason: extra?.reason,
        playerName: verifiedName,
        resellerName: order.reseller?.companyName,
        voucherCode: extra?.voucherCode,
        previousBalance: type === 'SUCCESS' ? currentBal + ordAmt : currentBal,
        newBalance: type === 'SUCCESS' ? currentBal : currentBal + ordAmt,
        createdAt: order.createdAt,
        updatedAt: new Date(),
      })
      .catch((err) => {
        this.logger.warn(`Failed to update Telegram notification for ${order.orderNumber}: ${err.message}`);
      });
  }
}

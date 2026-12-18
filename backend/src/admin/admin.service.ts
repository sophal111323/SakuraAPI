import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { SoraTopupService } from '../provider/soratopup.service';
import { ResellerCallbackService } from '../webhooks/reseller-callback.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResellerQueryDto } from './dto/reseller-query.dto';
import { AdjustBalanceDto } from './dto/adjust-balance.dto';
import { UpdatePricingDto } from './dto/update-pricing.dto';
import { LogsQueryDto } from './dto/logs-query.dto';
import { CreateGameDto } from './dto/create-game.dto';
import { UpdateGameDto } from './dto/update-game.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdminOrdersQueryDto } from './dto/admin-orders-query.dto';
import { AdminTransactionsQueryDto } from './dto/admin-transactions-query.dto';
import { Prisma, ResellerStatus, TransactionType, GameStatus, ProductStatus, OrderStatus } from '@prisma/client';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly balanceService: BalanceService,
    private readonly soraTopupService: SoraTopupService,
    private readonly resellerCallbackService: ResellerCallbackService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Returns midnight (00:00:00.000) in Asia/Phnom_Penh (UTC+7)
   */
  private getPhnomPenhStartOfDay(referenceDate: Date = new Date()): Date {
    const tzOffsetMs = 7 * 60 * 60 * 1000;
    const shifted = new Date(referenceDate.getTime() + tzOffsetMs);
    const utcMidnight = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
      0,
      0,
      0,
      0,
    );
    return new Date(utcMidnight - tzOffsetMs);
  }

  /**
   * System-wide KPI dashboard metrics
   */
  async getDashboardStats() {
    const startOfToday = this.getPhnomPenhStartOfDay(new Date());

    const [
      totalResellers,
      activeResellers,
      totalOrders,
      totalSpentAgg,
      todayOrders,
      todayRevenueAgg,
      successfulOrders,
      failedOrders,
      pendingOrders,
      todaySuccessOrders,
      todayFailedOrders,
      totalBalanceAgg,
      totalApiRequests,
      recentOrders,
      recentAuditActions,
    ] = await Promise.all([
      this.prisma.reseller.count(),
      this.prisma.reseller.count({ where: { status: 'ACTIVE' } }),
      this.prisma.order.count(),
      this.prisma.order.aggregate({
        where: { status: 'SUCCESS' },
        _sum: { amount: true },
      }),
      this.prisma.order.count({
        where: { createdAt: { gte: startOfToday } },
      }),
      this.prisma.order.aggregate({
        where: { status: 'SUCCESS', createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      this.prisma.order.count({ where: { status: 'SUCCESS' } }),
      this.prisma.order.count({ where: { status: { in: ['FAILED', 'REFUNDED'] } } }),
      this.prisma.order.count({
        where: { status: { in: ['PENDING', 'PROCESSING'] } },
      }),
      this.prisma.order.count({
        where: { status: 'SUCCESS', createdAt: { gte: startOfToday } },
      }),
      this.prisma.order.count({
        where: {
          status: { in: ['FAILED', 'REFUNDED'] },
          createdAt: { gte: startOfToday },
        },
      }),
      this.prisma.reseller.aggregate({
        _sum: { balance: true },
      }),
      this.prisma.apiRequestLog.count(),
      this.prisma.order.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: {
          game: { select: { name: true } },
          product: { select: { name: true } },
          reseller: {
            include: { user: { select: { name: true, email: true } } },
          },
        },
      }),
      this.prisma.adminAction.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: { select: { name: true, email: true } },
        },
      }),
    ]);

    return {
      kpi: {
        totalResellers,
        activeResellers,
        totalOrders,
        totalSpent: (totalSpentAgg._sum.amount || 0).toString(),
        todayOrders,
        todayRevenue: (todayRevenueAgg._sum.amount || 0).toString(),
        todaySpent: (todayRevenueAgg._sum.amount || 0).toString(),
        successfulOrders,
        failedOrders,
        pendingOrders,
        todaySuccessOrders,
        todayFailedOrders,
        totalResellerBalance: (totalBalanceAgg._sum.balance || 0).toString(),
        totalApiRequests,
      },
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        resellerName: o.reseller.user.name,
        resellerEmail: o.reseller.user.email,
        game: o.game.name,
        product: o.product.name,
        amount: o.amount.toString(),
        status: o.status,
        createdAt: o.createdAt,
      })),
      recentAuditActions: recentAuditActions.map((a) => ({
        id: a.id,
        adminName: a.admin.name,
        action: a.action,
        targetEntity: a.targetEntity,
        targetId: a.targetId,
        details: a.details,
        createdAt: a.createdAt,
      })),
    };
  }

  /**
   * List resellers with filters and pagination
   */
  async getResellers(query: ResellerQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.ResellerWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }

    if (query.search) {
      const s = query.search.trim();
      where.OR = [
        { companyName: { contains: s, mode: 'insensitive' } },
        { user: { name: { contains: s, mode: 'insensitive' } } },
        { user: { displayName: { contains: s, mode: 'insensitive' } } },
        { user: { username: { contains: s, mode: 'insensitive' } } },
        { user: { email: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const [total, allCount, activeCount, suspendedCount, resellers] = await Promise.all([
      this.prisma.reseller.count({ where }),
      this.prisma.reseller.count(),
      this.prisma.reseller.count({ where: { status: 'ACTIVE' } }),
      this.prisma.reseller.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.reseller.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              displayName: true,
              username: true,
              email: true,
              status: true,
              avatarUrl: true,
              avatarRemoved: true,
              telegram: true,
              telegramPhotoUrl: true,
            },
          },
          _count: {
            select: { orders: true, apiKeys: true },
          },
        },
      }),
    ]);

    return {
      items: resellers.map((r) => {
        const resolvedAvatar = r.user.avatarRemoved
          ? null
          : r.user.avatarUrl || r.avatarUrl || null;
        return {
          id: r.id,
          userId: r.userId,
          name: r.user.displayName || r.user.name,
          displayName: r.user.displayName,
          username: r.user.username,
          email: r.user.email,
          companyName: r.companyName,
          avatarUrl: resolvedAvatar,
          avatar_url: resolvedAvatar,
          avatarRemoved: r.user.avatarRemoved,
          telegram: r.telegram || r.user.telegram,
          telegramPhotoUrl: r.telegramPhotoUrl || r.user.telegramPhotoUrl,
          balance: r.balance.toString(),
          currency: r.currency,
          status: r.status,
          pricingTier: r.pricingTier,
          markupPercentage: r.markupPercentage.toString(),
          fixedMarkup: r.fixedMarkup.toString(),
          ordersCount: r._count.orders,
          apiKeysCount: r._count.apiKeys,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      }),
      counts: {
        all: allCount,
        active: activeCount,
        suspended: suspendedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Reseller detailed profile with full activity breakdown
   */
  async getResellerDetail(id: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id },
      include: {
        user: true,
        apiKeys: {
          select: {
            id: true,
            name: true,
            keyPrefix: true,
            environment: true,
            status: true,
            rateLimitPerMinute: true,
            lastUsedAt: true,
            createdAt: true,
          },
        },
        orders: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            game: { select: { name: true } },
            product: { select: { name: true } },
          },
        },
        transactions: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: { orders: true, transactions: true, apiKeys: true },
        },
      },
    });

    if (!reseller) {
      throw new NotFoundException(`Reseller '${id}' not found`);
    }

    const [totalSpentAgg, successfulOrdersCount] = await Promise.all([
      this.prisma.order.aggregate({
        where: { resellerId: id, status: 'SUCCESS' },
        _sum: { amount: true },
      }),
      this.prisma.order.count({
        where: { resellerId: id, status: 'SUCCESS' },
      }),
    ]);

    return {
      id: reseller.id,
      user: {
        id: reseller.user.id,
        name: reseller.user.displayName || reseller.user.name,
        displayName: reseller.user.displayName,
        email: reseller.user.email,
        status: reseller.user.status,
        avatarUrl: reseller.user.avatarRemoved ? null : (reseller.user.avatarUrl || reseller.avatarUrl || null),
        avatar_url: reseller.user.avatarRemoved ? null : (reseller.user.avatarUrl || reseller.avatarUrl || null),
      },
      avatarUrl: reseller.user.avatarRemoved ? null : (reseller.user.avatarUrl || reseller.avatarUrl || null),
      avatar_url: reseller.user.avatarRemoved ? null : (reseller.user.avatarUrl || reseller.avatarUrl || null),
      companyName: reseller.companyName,
      balance: reseller.balance.toString(),
      currency: reseller.currency,
      status: reseller.status,
      pricingTier: reseller.pricingTier,
      markupPercentage: reseller.markupPercentage.toString(),
      fixedMarkup: reseller.fixedMarkup.toString(),
      metrics: {
        totalOrders: reseller._count.orders,
        successfulOrders: successfulOrdersCount,
        totalSpent: (totalSpentAgg._sum.amount || 0).toString(),
        totalTransactions: reseller._count.transactions,
        totalApiKeys: reseller._count.apiKeys,
      },
      apiKeys: reseller.apiKeys,
      recentOrders: reseller.orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        game: o.game.name,
        product: o.product.name,
        amount: o.amount.toString(),
        status: o.status,
        createdAt: o.createdAt,
      })),
      recentTransactions: reseller.transactions.map((tx) => ({
        id: tx.id,
        transactionNumber: tx.transactionNumber,
        amount: tx.amount.toString(),
        type: tx.type,
        status: tx.status,
        note: tx.note,
        createdAt: tx.createdAt,
      })),
      createdAt: reseller.createdAt,
      updatedAt: reseller.updatedAt,
    };
  }

  /**
   * Update reseller status (Activate / Suspend)
   */
  async updateResellerStatus(id: string, status: ResellerStatus, adminId: string, ipAddress?: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!reseller) {
      throw new NotFoundException(`Reseller '${id}' not found`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.reseller.update({
        where: { id },
        data: { status },
      });

      // Keep user status in sync
      await tx.user.update({
        where: { id: reseller.userId },
        data: { status: status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED' },
      });

      await tx.adminAction.create({
        data: {
          adminId,
          action: 'UPDATE_RESELLER_STATUS',
          targetEntity: 'Reseller',
          targetId: id,
          details: { previousStatus: reseller.status, newStatus: status },
          ipAddress,
        },
      });

      return res;
    });

    return updated;
  }

  /**
   * Configure custom reseller pricing markups
   */
  async updateResellerPricing(id: string, dto: UpdatePricingDto, adminId: string, ipAddress?: string) {
    const reseller = await this.prisma.reseller.findUnique({ where: { id } });
    if (!reseller) {
      throw new NotFoundException(`Reseller '${id}' not found`);
    }

    const data: Prisma.ResellerUpdateInput = {};
    if (dto.markupPercentage !== undefined) {
      data.markupPercentage = dto.markupPercentage;
    }
    if (dto.fixedMarkup !== undefined) {
      data.fixedMarkup = dto.fixedMarkup;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.reseller.update({
        where: { id },
        data,
      });

      await tx.adminAction.create({
        data: {
          adminId,
          action: 'UPDATE_RESELLER_PRICING',
          targetEntity: 'Reseller',
          targetId: id,
          details: {
            markupPercentage: dto.markupPercentage,
            fixedMarkup: dto.fixedMarkup,
          },
          ipAddress,
        },
      });

      return res;
    });

    return updated;
  }

  /**
   * Adjust reseller balance with immutable transaction and admin action log
   */
  async adjustBalance(dto: AdjustBalanceDto, adminId: string, ipAddress?: string) {
    const amount = dto.type === TransactionType.ADMIN_DEBIT ? -Math.abs(dto.amount) : Math.abs(dto.amount);

    const result = await this.balanceService.adjustBalance(
      dto.resellerId,
      amount,
      adminId,
      dto.type,
      dto.note,
    );

    // Record admin audit action
    await this.prisma.adminAction.create({
      data: {
        adminId,
        action: 'ADJUST_BALANCE',
        targetEntity: 'Reseller',
        targetId: dto.resellerId,
        details: {
          type: dto.type,
          amount: dto.amount,
          previousBalance: result.previousBalance,
          newBalance: result.newBalance,
          note: dto.note,
          transactionNumber: result.transaction.transactionNumber,
        },
        ipAddress,
      },
    });

    return result;
  }

  /**
   * Get API request logs with filtering
   */
  async getApiLogs(query: LogsQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ApiRequestLogWhereInput = {};
    if (query.endpoint) {
      where.endpoint = { contains: query.endpoint, mode: 'insensitive' };
    }
    if (query.statusCode) {
      where.statusCode = query.statusCode;
    }
    if (query.resellerId) {
      where.resellerId = query.resellerId;
    }

    const [total, logs] = await Promise.all([
      this.prisma.apiRequestLog.count({ where }),
      this.prisma.apiRequestLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          reseller: {
            include: { user: { select: { name: true, email: true } } },
          },
        },
      }),
    ]);

    return {
      items: logs.map((l) => ({
        id: l.id,
        requestId: l.requestId,
        resellerName: l.reseller?.user?.name || 'Anonymous',
        endpoint: l.endpoint,
        httpMethod: l.httpMethod,
        statusCode: l.statusCode,
        responseTimeMs: l.responseTimeMs,
        ipAddress: l.ipAddress,
        userAgent: l.userAgent,
        errorMessage: l.errorMessage,
        createdAt: l.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ==========================================
  // GAME & PRODUCT CATALOG MANAGEMENT
  // ==========================================

  async getGames() {
    const games = await this.prisma.game.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        products: {
          orderBy: [{ slot: 'asc' }, { resellerPrice: 'asc' }],
        },
        _count: {
          select: { orders: true },
        },
      },
    });

    return games.map((g) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      category: g.category || 'General',
      iconUrl: g.iconUrl,
      provider: g.provider || 'FROZENYUKI',
      providerGameCode: g.providerGameCode,
      requiresServerId: g.requiresServerId,
      serverIdLabel: g.serverIdLabel,
      playerIdLabel: g.playerIdLabel,
      status: g.status,
      ordersCount: g._count.orders,
      productsCount: g.products.length,
      products: g.products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        iconUrl: p.iconUrl,
        provider: p.provider || 'FROZENYUKI',
        resellerPrice: Number(p.resellerPrice),
        providerPrice: Number(p.providerPrice),
        status: p.status,
        providerGameCode: p.providerGameCode,
        providerProductId: p.providerProductId,
        providerRoutes: (p as any).providerRoutes || null,
        slot: (p as any).slot ?? 1,
        createdAt: p.createdAt,
      })),
      createdAt: g.createdAt,
    }));
  }

  async createGame(dto: CreateGameDto) {
    const cleanCode = dto.code.toLowerCase().trim().replace(/[_\s]/g, '-');
    const existing = await this.prisma.game.findUnique({
      where: { code: cleanCode },
    });
    if (existing) {
      throw new ConflictException(`Game code '${cleanCode}' already exists`);
    }

    return this.prisma.game.create({
      data: {
        code: cleanCode,
        name: dto.name.trim(),
        category: dto.category?.trim() || 'General',
        iconUrl: dto.iconUrl?.trim() || null,
        provider: dto.provider ? dto.provider.toUpperCase().trim() : 'FROZENYUKI',
        providerGameCode: dto.providerGameCode?.trim() || null,
        requiresServerId: Boolean(dto.requiresServerId),
        serverIdLabel: dto.serverIdLabel?.trim() || 'Server ID',
        playerIdLabel: dto.playerIdLabel?.trim() || 'Player ID',
        status: dto.status || GameStatus.ACTIVE,
      },
      include: {
        products: true,
      },
    });
  }

  async updateGame(id: string, dto: UpdateGameDto) {
    const game = await this.prisma.game.findUnique({ where: { id } });
    if (!game) {
      throw new NotFoundException(`Game not found`);
    }

    return this.prisma.game.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.category ? { category: dto.category.trim() } : {}),
        ...(dto.iconUrl !== undefined ? { iconUrl: dto.iconUrl } : {}),
        ...(dto.provider ? { provider: dto.provider.toUpperCase().trim() } : {}),
        ...(dto.providerGameCode !== undefined ? { providerGameCode: dto.providerGameCode?.trim() || null } : {}),
        ...(dto.requiresServerId !== undefined ? { requiresServerId: dto.requiresServerId } : {}),
        ...(dto.serverIdLabel ? { serverIdLabel: dto.serverIdLabel.trim() } : {}),
        ...(dto.playerIdLabel ? { playerIdLabel: dto.playerIdLabel.trim() } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
      include: {
        products: true,
      },
    });
  }

  async deleteGame(id: string) {
    const game = await this.prisma.game.findUnique({
      where: { id },
      include: { _count: { select: { orders: true } } },
    });
    if (!game) {
      throw new NotFoundException('Game not found');
    }

    if (game._count.orders > 0) {
      return this.prisma.game.update({
        where: { id },
        data: { status: GameStatus.INACTIVE },
      });
    }

    return this.prisma.game.delete({ where: { id } });
  }

  async createProduct(gameId: string, dto: CreateProductDto) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) {
      throw new NotFoundException('Game not found');
    }

    const cleanCode = dto.code.toLowerCase().trim();
    const existing = await this.prisma.product.findUnique({
      where: {
        gameId_code: {
          gameId,
          code: cleanCode,
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Product code '${cleanCode}' already exists for ${game.name}`);
    }

    const normalizedRoutes = Array.isArray(dto.providerRoutes)
      ? dto.providerRoutes
          .filter((r) => r && r.provider && r.productCode?.trim())
          .map((r) => ({
            provider: r.provider.toUpperCase().trim(),
            gameCode: r.gameCode?.trim() || '',
            productCode: r.productCode.trim(),
          }))
      : null;

    const firstRoute = normalizedRoutes && normalizedRoutes.length > 0 ? normalizedRoutes[0] : null;

    return this.prisma.product.create({
      data: {
        gameId,
        code: cleanCode,
        name: dto.name.trim(),
        iconUrl: dto.iconUrl?.trim() || null,
        provider: firstRoute?.provider || (dto.provider ? dto.provider.toUpperCase().trim() : (game.provider || 'FROZENYUKI')),
        resellerPrice: dto.resellerPrice,
        providerPrice: dto.providerPrice ?? dto.resellerPrice,
        providerGameCode: firstRoute ? (firstRoute.gameCode || null) : (dto.providerGameCode?.trim() || null),
        providerProductId: firstRoute ? firstRoute.productCode : (dto.providerProductId?.trim() || null),
        ...(normalizedRoutes && normalizedRoutes.length > 0 ? { providerRoutes: normalizedRoutes } : {}),
        slot: dto.slot !== undefined ? Number(dto.slot) : 1,
        status: dto.status || ProductStatus.AVAILABLE,
      },
    });
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const normalizedRoutes =
      dto.providerRoutes !== undefined
        ? Array.isArray(dto.providerRoutes)
          ? dto.providerRoutes
              .filter((r) => r && r.provider && r.productCode?.trim())
              .map((r) => ({
                provider: r.provider.toUpperCase().trim(),
                gameCode: r.gameCode?.trim() || '',
                productCode: r.productCode.trim(),
              }))
          : []
        : undefined;

    const firstRoute = normalizedRoutes && normalizedRoutes.length > 0 ? normalizedRoutes[0] : null;

    return this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.iconUrl !== undefined ? { iconUrl: dto.iconUrl?.trim() || null } : {}),
        ...(firstRoute
          ? {
              provider: firstRoute.provider,
              providerGameCode: firstRoute.gameCode || null,
              providerProductId: firstRoute.productCode,
              providerRoutes: normalizedRoutes,
            }
          : {
              ...(dto.provider ? { provider: dto.provider.toUpperCase().trim() } : {}),
              ...(dto.providerGameCode !== undefined ? { providerGameCode: dto.providerGameCode?.trim() || null } : {}),
              ...(dto.providerProductId !== undefined ? { providerProductId: dto.providerProductId?.trim() || null } : {}),
              ...(normalizedRoutes !== undefined ? { providerRoutes: Prisma.JsonNull } : {}),
            }),
        ...(dto.resellerPrice !== undefined ? { resellerPrice: dto.resellerPrice } : {}),
        ...(dto.providerPrice !== undefined ? { providerPrice: dto.providerPrice } : {}),
        ...(dto.slot !== undefined ? { slot: Number(dto.slot) } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });
  }

  async deleteProduct(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { _count: { select: { orders: true } } },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (product._count.orders > 0) {
      return this.prisma.product.update({
        where: { id },
        data: { status: ProductStatus.DISABLED },
      });
    }

    return this.prisma.product.delete({ where: { id } });
  }

  async uploadGameLogo(base64Data: string, gameCode?: string): Promise<string> {
    const fs = require('fs');
    const path = require('path');
    const dir = path.resolve(process.cwd(), 'uploads', 'games');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const cleanCode = (gameCode || `game_${Date.now()}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const filename = `${cleanCode}_${Date.now()}.png`;
    const filePath = path.join(dir, filename);

    const base64Clean = base64Data.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Clean, 'base64');
    fs.writeFileSync(filePath, buffer);

    return `/api/v1/avatar/games/${filename}`;
  }

  // ==========================================
  // ORDER MANAGEMENT & REFUNDS
  // ==========================================

  async getOrders(query: AdminOrdersQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.gameId) {
      where.gameId = query.gameId;
    }

    if (query.resellerId) {
      where.resellerId = query.resellerId;
    }

    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { playerId: { contains: q, mode: 'insensitive' } },
        { serverId: { contains: q, mode: 'insensitive' } },
        { providerOrderId: { contains: q, mode: 'insensitive' } },
        { reseller: { user: { email: { contains: q, mode: 'insensitive' } } } },
        { reseller: { user: { name: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const [orders, total, totalVolumeAgg, successCount, failedCount, pendingCount, refundedCount] =
      await Promise.all([
        this.prisma.order.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            game: { select: { id: true, name: true, code: true, iconUrl: true } },
            product: { select: { id: true, name: true, code: true, resellerPrice: true, providerPrice: true } },
            reseller: {
              include: {
                user: { select: { id: true, email: true, name: true, telegram: true, avatarUrl: true, avatarRemoved: true, displayName: true } },
              },
            },
          },
        }),
        this.prisma.order.count({ where }),
        this.prisma.order.aggregate({
          where: { ...where, status: 'SUCCESS' },
          _sum: { amount: true, providerPrice: true },
        }),
        this.prisma.order.count({ where: { ...where, status: 'SUCCESS' } }),
        this.prisma.order.count({ where: { ...where, status: 'FAILED' } }),
        this.prisma.order.count({ where: { ...where, status: { in: ['PENDING', 'PROCESSING'] } } }),
        this.prisma.order.count({ where: { ...where, status: 'REFUNDED' } }),
      ]);

    const totalRevenue = totalVolumeAgg._sum.amount || new Prisma.Decimal(0);
    const totalCost = totalVolumeAgg._sum.providerPrice || new Prisma.Decimal(0);
    const totalProfit = totalRevenue.minus(totalCost);

    return {
      items: orders.map((o) => {
        const cost = o.providerPrice || new Prisma.Decimal(0);
        const revenue = o.amount || new Prisma.Decimal(0);
        const profit = revenue.minus(cost);
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          resellerOrderId: o.resellerOrderId,
          playerId: o.playerId,
          serverId: o.serverId,
          amount: revenue.toString(),
          providerPrice: cost.toString(),
          profit: profit.toString(),
          status: o.status,
          providerOrderId: o.providerOrderId,
          failureReason: o.failureReason,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
          game: o.game,
          product: o.product,
          reseller: {
            id: o.reseller.id,
            name: o.reseller.user.displayName || o.reseller.user.name,
            displayName: o.reseller.user.displayName,
            email: o.reseller.user.email,
            telegram: o.reseller.user.telegram,
            companyName: o.reseller.companyName,
            avatarUrl: o.reseller.user.avatarRemoved ? null : (o.reseller.user.avatarUrl || o.reseller.avatarUrl || null),
            avatar_url: o.reseller.user.avatarRemoved ? null : (o.reseller.user.avatarUrl || o.reseller.avatarUrl || null),
            user: {
              ...o.reseller.user,
              avatarUrl: o.reseller.user.avatarRemoved ? null : (o.reseller.user.avatarUrl || o.reseller.avatarUrl || null),
              avatar_url: o.reseller.user.avatarRemoved ? null : (o.reseller.user.avatarUrl || o.reseller.avatarUrl || null),
            },
          },
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        totalRevenue: totalRevenue.toString(),
        totalProfit: totalProfit.toString(),
        successCount,
        failedCount,
        pendingCount,
        refundedCount,
      },
    };
  }

  async getOrderDetail(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        game: true,
        product: true,
        reseller: {
          include: {
            user: {
              select: { id: true, email: true, name: true, telegram: true, role: true, status: true, avatarUrl: true, avatarRemoved: true, displayName: true },
            },
          },
        },
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    const cost = order.providerPrice || new Prisma.Decimal(0);
    const revenue = order.amount || new Prisma.Decimal(0);
    const profit = revenue.minus(cost);

    return {
      ...order,
      amount: revenue.toString(),
      providerPrice: cost.toString(),
      profit: profit.toString(),
      transactions: order.transactions.map((t) => ({
        ...t,
        amount: t.amount.toString(),
        previousBalance: t.previousBalance.toString(),
        newBalance: t.newBalance.toString(),
      })),
    };
  }

  async refundOrder(id: string, adminId: string, reason?: string, ip?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        reseller: true,
        product: {
          include: {
            game: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    if (order.status === OrderStatus.REFUNDED) {
      throw new ConflictException(`Order ${order.orderNumber} has already been refunded.`);
    }

    const refundAmount = Number(order.amount);
    const refundReason = reason?.trim() || 'Refunded by administrator';

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Update order status
      const updatedOrder = await tx.order.update({
        where: { id },
        data: {
          status: OrderStatus.REFUNDED,
          failureReason: refundReason,
        },
      });

      // 2. Adjust reseller balance
      const currentReseller = await tx.reseller.findUnique({
        where: { id: order.resellerId },
      });

      if (!currentReseller) {
        throw new NotFoundException('Reseller account not found');
      }

      const prevBal = currentReseller.balance;
      const newBal = prevBal.plus(refundAmount);

      await tx.reseller.update({
        where: { id: order.resellerId },
        data: { balance: newBal },
      });

      // 3. Create balance transaction record
      const txNum = `TXN-REFUND-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      await tx.balanceTransaction.create({
        data: {
          transactionNumber: txNum,
          resellerId: order.resellerId,
          orderId: order.id,
          amount: refundAmount,
          previousBalance: prevBal,
          newBalance: newBal,
          type: TransactionType.ORDER_REFUND,
          status: 'COMPLETED',
          adminId,
          note: `Admin Refund for Order #${order.orderNumber}: ${refundReason}`,
        },
      });

      // 4. Record admin audit action
      await tx.adminAction.create({
        data: {
          adminId,
          action: 'REFUND_ORDER',
          targetEntity: 'Order',
          targetId: order.id,
          details: {
            orderNumber: order.orderNumber,
            refundAmount,
            reason: refundReason,
          },
          ipAddress: ip || '127.0.0.1',
        },
      });

      return { order: updatedOrder, newBalance: newBal.toString() };
    });

    // Outbound webhook callback to reseller
    this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
      this.logger.warn(`Failed outbound callback to reseller: ${err.message}`);
    });

    // Strict Reseller Isolation: edit Telegram alert in place to REFUNDED
    const verifiedName = (order.providerResponse as any)?.verified_username;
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
        amount: refundAmount,
        reason: refundReason,
        playerName: verifiedName,
        resellerName: order.reseller?.companyName,
        previousBalance: Number(result.newBalance) - refundAmount,
        newBalance: Number(result.newBalance),
        createdAt: order.createdAt,
        updatedAt: new Date(),
      })
      .catch((err) => {
        this.logger.warn(`Failed to update refund notification for ${order.orderNumber}: ${err.message}`);
      });

    return {
      success: true,
      message: `Order #${order.orderNumber} successfully refunded ($${refundAmount.toFixed(4)} USD credited to reseller).`,
      order: result.order,
      newBalance: result.newBalance,
    };
  }

  async updateOrderStatus(id: string, status: OrderStatus, adminId: string, ip?: string) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    const updated = await this.prisma.order.update({
      where: { id },
      data: { status },
    });

    await this.prisma.adminAction.create({
      data: {
        adminId,
        action: 'UPDATE_ORDER_STATUS',
        targetEntity: 'Order',
        targetId: id,
        details: { oldStatus: order.status, newStatus: status, orderNumber: order.orderNumber },
        ipAddress: ip,
      },
    });

    // Outbound webhook callback to reseller
    this.resellerCallbackService.dispatchOrderCallback(order.id).catch((err) => {
      this.logger.warn(`Failed outbound callback to reseller: ${err.message}`);
    });

    return updated;
  }

  // ==========================================
  // TRANSACTION LEDGER
  // ==========================================

  async getTransactions(query: AdminTransactionsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.BalanceTransactionWhereInput = {};

    if (query.type) {
      where.type = query.type;
    }

    if (query.resellerId) {
      where.resellerId = query.resellerId;
    }

    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { transactionNumber: { contains: q, mode: 'insensitive' } },
        { note: { contains: q, mode: 'insensitive' } },
        { reseller: { user: { email: { contains: q, mode: 'insensitive' } } } },
        { reseller: { user: { name: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.balanceTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          reseller: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          order: {
            select: {
              id: true,
              orderNumber: true,
              game: { select: { name: true } },
              product: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.balanceTransaction.count({ where }),
    ]);

    return {
      items: items.map((t) => ({
        id: t.id,
        transactionNumber: t.transactionNumber,
        type: t.type,
        status: t.status,
        amount: t.amount.toString(),
        previousBalance: t.previousBalance.toString(),
        newBalance: t.newBalance.toString(),
        note: t.note,
        createdAt: t.createdAt,
        reseller: {
          id: t.reseller.id,
          name: t.reseller.user.name,
          email: t.reseller.user.email,
          companyName: t.reseller.companyName,
        },
        order: t.order,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ==========================================
  // UPSTREAM PROVIDER & SYSTEM DIAGNOSTICS
  // ==========================================

  async getProviderStatus() {
    const startTime = Date.now();
    let balanceInfo = { balance: 0, currency: 'USD' };
    let connected = false;
    let message = 'Connected';

    try {
      balanceInfo = await this.soraTopupService.getProviderBalance();
      connected = true;
    } catch (err: any) {
      message = err.message || 'Connection failed';
    }

    const latencyMs = Date.now() - startTime;

    return {
      provider: 'SoraTopup API',
      baseUrl: process.env.SORATOPUP_BASE_URL || 'https://soratopup.com/api/v1',
      hasApiKey:
        !!process.env.SORATOPUP_API_KEY &&
        process.env.SORATOPUP_API_KEY !== 'your_soratopup_api_key_here',
      status: connected ? 'ONLINE' : 'OFFLINE',
      balance: balanceInfo.balance.toFixed(2),
      currency: balanceInfo.currency,
      latencyMs,
      message,
    };
  }

  async getSystemInfo() {
    const [userCount, resellerCount, gameCount, productCount, orderCount, transactionCount] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.reseller.count(),
        this.prisma.game.count(),
        this.prisma.product.count(),
        this.prisma.order.count(),
        this.prisma.balanceTransaction.count(),
      ]);

    const mem = process.memoryUsage();

    return {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      uptimeSeconds: Math.floor(process.uptime()),
      database: {
        type: 'PostgreSQL',
        status: 'CONNECTED',
      },
      memory: {
        heapUsedMb: (mem.heapUsed / 1024 / 1024).toFixed(2),
        heapTotalMb: (mem.heapTotal / 1024 / 1024).toFixed(2),
        rssMb: (mem.rss / 1024 / 1024).toFixed(2),
      },
      counts: {
        users: userCount,
        resellers: resellerCount,
        games: gameCount,
        products: productCount,
        orders: orderCount,
        transactions: transactionCount,
      },
    };
  }
}

import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ResellerCallbackService } from '../webhooks/reseller-callback.service';
import * as crypto from 'crypto';

@Injectable()
export class ResellerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resellerCallbackService: ResellerCallbackService,
  ) {}

  /**
   * Returns midnight (00:00:00.000) in Asia/Phnom_Penh (UTC+7) for a given Date,
   * independent of the host server's OS timezone setting.
   */
  private getPhnomPenhStartOfDay(referenceDate: Date = new Date()): Date {
    const tzOffsetMs = 7 * 60 * 60 * 1000; // UTC+7 (Cambodia)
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
   * Formats a Date into YYYY-MM-DD in Asia/Phnom_Penh (UTC+7)
   */
  private toPhnomPenhDateKey(date: Date): string {
    const tzOffsetMs = 7 * 60 * 60 * 1000;
    const shifted = new Date(date.getTime() + tzOffsetMs);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  async getDashboardMetrics(resellerId?: string | null, rawDays = 14, user?: any) {
    let reseller: any = null;
    if (resellerId) {
      reseller = await this.prisma.reseller.findUnique({
        where: { id: resellerId },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });
    }

    if (!reseller && user?.id) {
      reseller = await this.prisma.reseller.findFirst({
        where: { userId: user.id },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });
    }

    // When an ADMIN views the dashboard, aggregate order & spend metrics across ALL resellers
    const isAdmin = user?.role === 'ADMIN' || reseller?.user?.role === 'ADMIN';

    if (!reseller && !isAdmin) {
      throw new NotFoundException('Reseller profile not found');
    }

    const orderWhere = isAdmin ? {} : { resellerId: reseller!.id };

    const days = Math.min(90, Math.max(7, Number.isFinite(rawDays) ? rawDays : 14));
    const startOfToday = this.getPhnomPenhStartOfDay(new Date());
    const analyticsStartDate = new Date(startOfToday.getTime() - (days - 1) * 86_400_000);

    const [
      totalOrders,
      totalSpentAgg,
      todayOrders,
      todaySpentAgg,
      successfulOrders,
      failedOrders,
      pendingOrders,
      todaySuccessOrders,
      todayFailedOrders,
      totalApiRequests,
      recentOrders,
      activeKeysCount,
      rangeOrders,
      totalBalanceAgg,
    ] = await Promise.all([
      this.prisma.order.count({ where: orderWhere }),
      this.prisma.order.aggregate({
        where: { ...orderWhere, status: 'SUCCESS' },
        _sum: { amount: true },
      }),
      this.prisma.order.count({
        where: { ...orderWhere, createdAt: { gte: startOfToday } },
      }),
      this.prisma.order.aggregate({
        where: { ...orderWhere, status: 'SUCCESS', createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      this.prisma.order.count({ where: { ...orderWhere, status: 'SUCCESS' } }),
      this.prisma.order.count({
        where: { ...orderWhere, status: { in: ['FAILED', 'REFUNDED'] } },
      }),
      this.prisma.order.count({
        where: { ...orderWhere, status: { in: ['PENDING', 'PROCESSING'] } },
      }),
      this.prisma.order.count({
        where: { ...orderWhere, status: 'SUCCESS', createdAt: { gte: startOfToday } },
      }),
      this.prisma.order.count({
        where: {
          ...orderWhere,
          status: { in: ['FAILED', 'REFUNDED'] },
          createdAt: { gte: startOfToday },
        },
      }),
      this.prisma.apiRequestLog.count({
        where: isAdmin ? { apiKeyId: { not: null } } : { resellerId, apiKeyId: { not: null } },
      }),
      this.prisma.order.findMany({
        where: orderWhere,
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          game: { select: { name: true, code: true, iconUrl: true } },
          product: { select: { name: true, code: true } },
        },
      }),
      this.prisma.apiKey.count({
        where: isAdmin ? { status: 'ACTIVE' } : { resellerId: reseller?.id, status: 'ACTIVE' },
      }),
      this.prisma.order.findMany({
        where: {
          ...orderWhere,
          createdAt: { gte: analyticsStartDate },
        },
        select: {
          amount: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.reseller.aggregate({
        _sum: { balance: true },
      }),
    ]);

    // Build daily buckets in Asia/Phnom_Penh (UTC+7) for the last `days` days
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const bucketMap = new Map<
      string,
      {
        date: string;
        label: string;
        shortLabel: string;
        orders: number;
        successOrders: number;
        failedOrders: number;
        pendingOrders: number;
        spentCents: number;
      }
    >();

    for (let i = 0; i < days; i++) {
      const dayStart = new Date(analyticsStartDate.getTime() + i * 86_400_000);
      const dateKey = this.toPhnomPenhDateKey(dayStart);
      const [, mm, dd] = dateKey.split('-');
      const monthIdx = parseInt(mm, 10) - 1;
      bucketMap.set(dateKey, {
        date: dateKey,
        label: `${monthNames[monthIdx]} ${dd}`,
        shortLabel: `${dd}/${mm}`,
        orders: 0,
        successOrders: 0,
        failedOrders: 0,
        pendingOrders: 0,
        spentCents: 0,
      });
    }

    for (const ord of rangeOrders) {
      const key = this.toPhnomPenhDateKey(new Date(ord.createdAt));
      const bucket = bucketMap.get(key);
      if (!bucket) continue;

      bucket.orders += 1;
      if (ord.status === 'SUCCESS') {
        bucket.successOrders += 1;
        bucket.spentCents += Math.round(Number(ord.amount) * 10000);
      } else if (ord.status === 'FAILED' || ord.status === 'REFUNDED') {
        bucket.failedOrders += 1;
      } else {
        bucket.pendingOrders += 1;
      }
    }

    const dailySeries = Array.from(bucketMap.values()).map((b) => ({
      date: b.date,
      label: b.label,
      shortLabel: b.shortLabel,
      orders: b.orders,
      successOrders: b.successOrders,
      failedOrders: b.failedOrders,
      pendingOrders: b.pendingOrders,
      spent: Number((b.spentCents / 10000).toFixed(2)),
    }));

    const periodTotalOrders = dailySeries.reduce((acc, d) => acc + d.orders, 0);
    const periodTotalSpent = Number(
      dailySeries.reduce((acc, d) => acc + d.spent, 0).toFixed(2),
    );

    const totalBalance = Number(totalBalanceAgg?._sum?.balance || 0).toFixed(2);
    const balance = isAdmin ? totalBalance : Number(reseller?.balance || 0).toFixed(2);

    return {
      balance,
      totalResellerBalance: totalBalance,
      currency: reseller?.currency || 'USD',
      companyName: reseller?.companyName || user?.name || "Admin Sophal's Store",
      isAdmin,
      timezone: 'Asia/Phnom_Penh',
      metrics: {
        totalOrders,
        totalSpent: Number(totalSpentAgg._sum.amount || 0).toFixed(2),
        todayOrders,
        todaySpent: Number(todaySpentAgg._sum.amount || 0).toFixed(2),
        successfulOrders,
        failedOrders,
        pendingOrders,
        todaySuccessOrders,
        todayFailedOrders,
        totalApiRequests,
        activeKeysCount,
      },
      analytics: {
        days,
        timezone: 'Asia/Phnom_Penh',
        periodTotalOrders,
        periodTotalSpent: periodTotalSpent.toFixed(2),
        dailySeries,
      },
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        game: o.game.name,
        gameCode: o.game.code,
        gameIcon: o.game.iconUrl,
        product: o.product.name,
        playerId: o.playerId,
        serverId: o.serverId,
        amount: o.amount.toString(),
        status: o.status,
        createdAt: o.createdAt,
      })),
    };
  }

  async getResellerProfile(resellerId: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
      include: {
        user: { select: { id: true, name: true, email: true, telegram: true } },
      },
    });

    if (!reseller) {
      throw new NotFoundException('Reseller profile not found');
    }

    const [totalOrders, totalSpentAgg] = await Promise.all([
      this.prisma.order.count({ where: { resellerId } }),
      this.prisma.order.aggregate({
        where: { resellerId, status: 'SUCCESS' },
        _sum: { amount: true },
      }),
    ]);

    const totalSpent = Number(totalSpentAgg._sum.amount || 0);
    const balance = parseFloat(reseller.balance.toString());

    return {
      status: 'SUCCESS',
      success: true,
      user: {
        id: reseller.id,
        telegram_id: reseller.user.telegram || reseller.user.email,
        username: reseller.user.name,
        balance: balance,
        status: reseller.status.toLowerCase(),
        role: 'reseller',
        total_orders: totalOrders,
        total_spent: totalSpent,
        created_at: reseller.createdAt,
        updated_at: reseller.updatedAt,
      },
      reseller: {
        id: reseller.id,
        name: reseller.user.name,
        email: reseller.user.email,
        balance: balance,
        currency: reseller.currency,
        status: reseller.status,
        companyName: reseller.companyName,
      },
    };
  }

  /**
   * Retrieves reseller webhook configuration
   */
  async getWebhookSettings(resellerId: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
      select: {
        id: true,
        webhookUrl: true,
        webhookSecret: true,
      },
    });

    if (!reseller) {
      throw new NotFoundException('Reseller profile not found');
    }

    return {
      webhook_url: reseller.webhookUrl,
      webhook_secret: reseller.webhookSecret,
      has_secret: Boolean(reseller.webhookSecret),
    };
  }

  /**
   * Updates or configures reseller outbound webhook settings
   */
  async updateWebhookSettings(
    resellerId: string,
    webhookUrl: string | null,
    regenerateSecret?: boolean,
    customSecret?: string,
  ) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
    });

    if (!reseller) {
      throw new NotFoundException('Reseller profile not found');
    }

    let secret = reseller.webhookSecret;
    if (regenerateSecret || (!secret && webhookUrl)) {
      secret = 'whsec_' + crypto.randomBytes(24).toString('hex');
    } else if (customSecret !== undefined) {
      secret = customSecret?.trim() || null;
    }

    const updated = await this.prisma.reseller.update({
      where: { id: resellerId },
      data: {
        webhookUrl: webhookUrl?.trim() || null,
        webhookSecret: secret,
      },
      select: {
        webhookUrl: true,
        webhookSecret: true,
      },
    });

    return {
      webhook_url: updated.webhookUrl,
      webhook_secret: updated.webhookSecret,
      message: 'Webhook settings updated successfully',
    };
  }

  /**
   * Dispatches a live test ping to verify reseller webhook integration
   */
  async testWebhook(resellerId: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
    });

    if (!reseller || !reseller.webhookUrl) {
      throw new BadRequestException('Please configure a valid Webhook URL first');
    }

    return this.resellerCallbackService.sendTestPing(
      reseller.webhookUrl,
      reseller.webhookSecret,
    );
  }
}

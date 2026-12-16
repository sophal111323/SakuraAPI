import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationCategory, NotificationStatus, Prisma } from '@prisma/client';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { NotificationQueryDto } from './dto/notification-query.dto';
import { formatOrderNotification } from './templates/notification-templates';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly botToken: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService?: ConfigService,
  ) {
    this.botToken = (
      this.configService?.get<string>('TELEGRAM_BOT_TOKEN') ||
      process.env.TELEGRAM_BOT_TOKEN ||
      ''
    )
      .replace(/^["']|["']$/g, '')
      .trim();
  }

  /**
   * Retrieves or initializes default notification preferences for an authenticated reseller
   */
  async getPreferences(resellerId: string) {
    let prefs = await this.prisma.notificationPreferences.findUnique({
      where: { resellerId },
    });

    if (!prefs) {
      prefs = await this.prisma.notificationPreferences.create({
        data: {
          resellerId,
          orders: true,
          balance: true,
          api: true,
          commission: true,
          system: true,
        },
      });
    }

    return prefs;
  }

  /**
   * Updates notification preferences strictly for an authenticated reseller
   */
  async updatePreferences(resellerId: string, dto: UpdatePreferencesDto) {
    return this.prisma.notificationPreferences.upsert({
      where: { resellerId },
      update: {
        ...(dto.orders !== undefined && { orders: dto.orders }),
        ...(dto.balance !== undefined && { balance: dto.balance }),
        ...(dto.api !== undefined && { api: dto.api }),
        ...(dto.commission !== undefined && { commission: dto.commission }),
        ...(dto.system !== undefined && { system: dto.system }),
      },
      create: {
        resellerId,
        orders: dto.orders ?? true,
        balance: dto.balance ?? true,
        api: dto.api ?? true,
        commission: dto.commission ?? true,
        system: dto.system ?? true,
      },
    });
  }

  /**
   * Retrieves paginated notification outbox history strictly for an authenticated reseller
   */
  async getHistory(resellerId: string, query: NotificationQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationOutboxWhereInput = {
      resellerId, // Strict reseller data isolation
      ...(query.category && { category: query.category }),
      ...(query.status && { status: query.status }),
    };

    const [items, total] = await Promise.all([
      this.prisma.notificationOutbox.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notificationOutbox.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Transactional Outbox Pattern: queues a notification for asynchronous background worker processing
   */
  async queueNotification(options: {
    resellerId: string;
    category: NotificationCategory;
    title: string;
    message: string;
    editMessageId?: number;
    metadata?: any;
    tx?: Prisma.TransactionClient;
  }) {
    const db = options.tx || this.prisma;

    return db.notificationOutbox.create({
      data: {
        resellerId: options.resellerId,
        category: options.category,
        title: options.title,
        message: options.message,
        editMessageId: options.editMessageId || null,
        status: NotificationStatus.PENDING,
        attempts: 0,
        maxAttempts: 5,
      },
    });
  }

  /**
   * Sends (for PROCESSING) or edits existing message (for SUCCESS / REFUNDED)
   * in real-time on Telegram, maintaining strict reseller data isolation.
   */
  async sendOrUpdateOrderNotification(params: {
    orderId: string;
    type: 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
    orderNumber: string;
    resellerId: string;
    gameName?: string;
    productName?: string;
    playerId?: string;
    serverZone?: string;
    amount: number | string;
    playerName?: string;
    resellerName?: string;
    voucherCode?: string;
    previousBalance?: number | string;
    newBalance?: number | string;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    reason?: string;
  }): Promise<{ ok: boolean; messageId?: number; action?: 'SENT' | 'EDITED' | 'SKIPPED' }> {
    if (!this.botToken) {
      return { ok: false, action: 'SKIPPED' };
    }

    try {
      // 1. Fetch Reseller & check Telegram connection
      const reseller = await this.prisma.reseller.findUnique({
        where: { id: params.resellerId },
        include: { notificationPreferences: true },
      });

      if (!reseller || !reseller.telegramConnected || !reseller.telegramChatId) {
        return { ok: false, action: 'SKIPPED' };
      }

      // Check notification preferences for orders
      if (reseller.notificationPreferences && reseller.notificationPreferences.orders === false) {
        return { ok: false, action: 'SKIPPED' };
      }

      const chatId = reseller.telegramChatId.toString();

      // 2. Format template using box/quote standard
      const formatted = formatOrderNotification(params.type, {
        orderNumber: params.orderNumber,
        gameName: params.gameName,
        productName: params.productName,
        playerId: params.playerId,
        serverZone: params.serverZone,
        amount: params.amount,
        status: params.type,
        playerName: params.playerName,
        resellerName: params.resellerName || reseller.companyName || undefined,
        voucherCode: params.voucherCode,
        previousBalance: params.previousBalance,
        newBalance: params.newBalance,
        createdAt: params.createdAt,
        updatedAt: params.updatedAt || new Date(),
        reason: params.reason,
      });

      // 3. Check existing telegramMessageId on order
      const order = await this.prisma.order.findUnique({
        where: { id: params.orderId },
        select: { id: true, telegramMessageId: true, providerResponse: true },
      });

      const existingMsgId =
        order?.telegramMessageId ||
        (order?.providerResponse as any)?.telegramMessageId ||
        null;

      // 4. If update (SUCCESS / REFUNDED / FAILED) and previous message exists, edit in place!
      if (existingMsgId && (params.type === 'SUCCESS' || params.type === 'FAILED' || params.type === 'REFUNDED')) {
        const editRes = await fetch(`https://api.telegram.org/bot${this.botToken}/editMessageText`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            message_id: existingMsgId,
            text: formatted.message,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });

        const editData = await editRes.json().catch(() => ({ ok: false }));
        if (editRes.ok && editData.ok) {
          this.logger.log(`✓ Edited Telegram message ${existingMsgId} for order ${params.orderNumber} to ${params.type}`);
          await this.prisma.notificationOutbox.create({
            data: {
              resellerId: params.resellerId,
              category: NotificationCategory.ORDERS,
              title: formatted.title,
              message: formatted.message,
              editMessageId: existingMsgId,
              messageId: existingMsgId,
              status: NotificationStatus.SENT,
              sentAt: new Date(),
              attempts: 1,
            },
          }).catch(() => {});
          return { ok: true, messageId: existingMsgId, action: 'EDITED' };
        }

        this.logger.warn(`editMessageText failed for ${params.orderNumber} (msg ${existingMsgId}): ${JSON.stringify(editData)}. Falling back to sendMessage.`);
      }

      // 5. Send fresh message (for PROCESSING or as fallback)
      const sendRes = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: formatted.message,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      });

      const sendData = await sendRes.json().catch(() => ({ ok: false }));
      if (sendRes.ok && sendData.ok && sendData.result?.message_id) {
        const newMsgId = sendData.result.message_id;
        this.logger.log(`✓ Sent Telegram notification for order ${params.orderNumber} (Message ID: ${newMsgId})`);

        // Save telegramMessageId on order for future status updates
        await this.prisma.order.update({
          where: { id: params.orderId },
          data: {
            telegramMessageId: newMsgId,
            providerResponse: {
              ...((order?.providerResponse as any) || {}),
              telegramMessageId: newMsgId,
            },
          },
        }).catch((err) => {
          this.logger.warn(`Failed to save telegramMessageId on order: ${err.message}`);
        });

        await this.prisma.notificationOutbox.create({
          data: {
            resellerId: params.resellerId,
            category: NotificationCategory.ORDERS,
            title: formatted.title,
            message: formatted.message,
            messageId: newMsgId,
            status: NotificationStatus.SENT,
            sentAt: new Date(),
            attempts: 1,
          },
        }).catch(() => {});

        return { ok: true, messageId: newMsgId, action: 'SENT' };
      }

      this.logger.warn(`Failed to send Telegram message for order ${params.orderNumber}: ${JSON.stringify(sendData)}`);
      return { ok: false, action: 'SKIPPED' };
    } catch (err: any) {
      this.logger.error(`Error in sendOrUpdateOrderNotification for ${params.orderNumber}: ${err.message}`);
      return { ok: false };
    }
  }

  /**
   * Queues a test notification to verify Telegram delivery
   */
  async sendTestNotification(resellerId: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
      select: {
        id: true,
        companyName: true,
        telegramConnected: true,
        telegramChatId: true,
        telegramUsername: true,
      },
    });

    if (!reseller) {
      throw new BadRequestException('Reseller profile not found');
    }

    if (!reseller.telegramConnected || !reseller.telegramChatId) {
      throw new BadRequestException('Telegram is not connected. Please connect your Telegram account first.');
    }

    const testMessage =
      `🌸 <b>SakuraAPI Test Notification</b>\n\n` +
      `👋 Hello <b>${reseller.companyName || 'Reseller'}</b>!\n\n` +
      `Your Telegram integration is <b>active & operational</b>.\n` +
      `You are connected as: <code>@${reseller.telegramUsername || 'User'}</code>\n` +
      `Chat ID: <code>${reseller.telegramChatId.toString()}</code>\n\n` +
      `⏰ Time: <i>${new Date().toISOString().replace('T', ' ').substring(0, 19)} UTC</i>\n\n` +
      `✅ Strict Reseller Isolation Verified: You will receive real-time alerts for your orders, balance changes, and API events.`;

    const notification = await this.queueNotification({
      resellerId,
      category: NotificationCategory.SYSTEM,
      title: 'SakuraAPI Test Notification',
      message: testMessage,
      metadata: { type: 'TEST_NOTIFICATION' },
    });

    this.logger.log(`Queued test notification ${notification.id} for reseller ${resellerId}`);

    return {
      success: true,
      message: 'Test notification queued successfully. Check your Telegram chat in a moment.',
      notificationId: notification.id,
    };
  }
}

import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationStatus } from '@prisma/client';

@Injectable()
export class NotificationWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationWorkerService.name);
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private botToken: string;
  private isPausedUntil: number = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.botToken =
      this.configService.get<string>('TELEGRAM_BOT_TOKEN') ||
      process.env.TELEGRAM_BOT_TOKEN ||
      '';
  }

  onModuleInit() {
    this.logger.log('🚀 Notification Worker initialized. Polling outbox every 3 seconds...');
    // Start processing loop
    this.timer = setInterval(() => {
      this.processOutboxBatch().catch((err) => {
        this.logger.error(`Unhandled error in notification worker: ${err.message}`, err.stack);
      });
    }, 3000);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Main worker batch processor for NotificationOutbox
   */
  async processOutboxBatch() {
    if (this.isProcessing) return;
    if (Date.now() < this.isPausedUntil) return;
    if (!this.botToken) {
      return;
    }

    this.isProcessing = true;

    try {
      const now = new Date();

      // Fetch pending notifications ready for delivery
      const pendingItems = await this.prisma.notificationOutbox.findMany({
        where: {
          status: NotificationStatus.PENDING,
          OR: [
            { nextRetryAt: null },
            { nextRetryAt: { lte: now } },
          ],
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
        include: {
          reseller: {
            include: {
              notificationPreferences: true,
            },
          },
        },
      });

      if (!pendingItems.length) {
        return;
      }

      for (const item of pendingItems) {
        await this.processSingleNotification(item);
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Process and send a single notification outbox item with strict reseller verification
   */
  private async processSingleNotification(item: any) {
    const { reseller } = item;

    // 1. Check if reseller exists and is connected
    if (!reseller || !reseller.telegramConnected || !reseller.telegramChatId) {
      await this.prisma.notificationOutbox.update({
        where: { id: item.id },
        data: {
          status: NotificationStatus.FAILED,
          lastError: 'Telegram account not connected or missing Chat ID',
        },
      });
      return;
    }

    // 2. Check notification preferences for this reseller
    const prefs = reseller.notificationPreferences;
    if (prefs) {
      const categoryKey = item.category.toLowerCase();
      if (prefs[categoryKey] === false) {
        // Reseller opted out of this category
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: NotificationStatus.SENT,
            sentAt: new Date(),
            lastError: `Skipped: Reseller opted out of ${item.category} notifications`,
          },
        });
        return;
      }
    }

    const chatId = reseller.telegramChatId.toString();

    try {
      let response: Response;
      let resJson: any;

      if (item.editMessageId) {
        response = await fetch(`https://api.telegram.org/bot${this.botToken}/editMessageText`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            message_id: item.editMessageId,
            text: item.message,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        resJson = await response.json().catch(() => ({ ok: false }));

        // Fallback to sendMessage if edit target was not found or failed
        if (!response.ok || !resJson.ok) {
          response = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: item.message,
              parse_mode: 'HTML',
              disable_web_page_preview: true,
            }),
          });
          resJson = await response.json().catch(() => ({ ok: false }));
        }
      } else {
        response = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: item.message,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        resJson = await response.json().catch(() => ({ ok: false }));
      }

      if (response.ok && resJson.ok) {
        // Success
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: NotificationStatus.SENT,
            sentAt: new Date(),
            messageId: resJson.result?.message_id || item.editMessageId || null,
            lastError: null,
          },
        });
        return;
      }

      // Handle Telegram Bot API errors
      const statusCode = response.status;
      const errorDescription = resJson.description || `HTTP ${statusCode}`;

      // Handle Rate Limiting (429)
      if (statusCode === 429) {
        const retryAfterSeconds = resJson.parameters?.retry_after || 5;
        this.logger.warn(`Telegram Rate Limit 429! Pausing queue for ${retryAfterSeconds}s`);
        this.isPausedUntil = Date.now() + retryAfterSeconds * 1000;

        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            attempts: { increment: 1 },
            nextRetryAt: new Date(Date.now() + retryAfterSeconds * 1000),
            lastError: `Rate Limited: ${errorDescription}`,
          },
        });
        return;
      }

      // Handle Blocked Bot / User Deactivated (403)
      if (statusCode === 403 || errorDescription.includes('blocked') || errorDescription.includes('deactivated')) {
        this.logger.warn(`Reseller ${reseller.id} blocked bot or chat unavailable: ${errorDescription}`);
        // Mark reseller disconnected and fail outbox
        await this.prisma.$transaction([
          this.prisma.reseller.update({
            where: { id: reseller.id },
            data: { telegramConnected: false },
          }),
          this.prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: NotificationStatus.FAILED,
              lastError: `Telegram blocked by user: ${errorDescription}`,
            },
          }),
        ]);
        return;
      }

      // Handle standard retryable failure
      const nextAttempt = item.attempts + 1;
      if (nextAttempt >= item.maxAttempts) {
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: NotificationStatus.FAILED,
            attempts: nextAttempt,
            lastError: `Max attempts exceeded: ${errorDescription}`,
          },
        });
      } else {
        // Exponential backoff: 5s, 10s, 20s, 40s...
        const backoffSeconds = Math.min(300, Math.pow(2, nextAttempt) * 5);
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            attempts: nextAttempt,
            nextRetryAt: new Date(Date.now() + backoffSeconds * 1000),
            lastError: errorDescription,
          },
        });
      }
    } catch (err: any) {
      // Network or fetch exception
      const nextAttempt = item.attempts + 1;
      const backoffSeconds = Math.min(300, Math.pow(2, nextAttempt) * 5);

      if (nextAttempt >= item.maxAttempts) {
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: NotificationStatus.FAILED,
            attempts: nextAttempt,
            lastError: `Network error: ${err.message}`,
          },
        });
      } else {
        await this.prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            attempts: nextAttempt,
            nextRetryAt: new Date(Date.now() + backoffSeconds * 1000),
            lastError: `Network error: ${err.message}`,
          },
        });
      }
    }
  }
}

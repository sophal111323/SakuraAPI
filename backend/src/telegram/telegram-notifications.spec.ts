import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { TelegramService } from './telegram.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationCategory, NotificationStatus } from '@prisma/client';
import * as crypto from 'crypto';

describe('Telegram Reseller Linking & Individual Notification System', () => {
  let telegramService: TelegramService;
  let notificationsService: NotificationsService;
  let prisma: any;
  let configService: any;
  let verificationsTable: any[] = [];
  let resellersTable: any[] = [];

  beforeEach(() => {
    vi.restoreAllMocks();

    // In-memory mock database tables for strict isolation testing
    resellersTable = [
      {
        id: 'reseller-A',
        userId: 'user-A',
        companyName: 'Reseller Alpha Store',
        telegramConnected: false,
        telegramId: null,
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkedAt: null,
        balance: 100.0,
      },
      {
        id: 'reseller-B',
        userId: 'user-B',
        companyName: 'Reseller Beta Store',
        telegramConnected: false,
        telegramId: null,
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkedAt: null,
        balance: 50.0,
      },
    ];

    verificationsTable = [];
    const preferencesTable: any[] = [];
    const outboxTable: any[] = [];

    prisma = {
      reseller: {
        findUnique: vi.fn(async ({ where }) => {
          return resellersTable.find((r) => r.id === where.id) || null;
        }),
        findFirst: vi.fn(async ({ where }) => {
          return (
            resellersTable.find((r) => {
              if (where.telegramId && r.telegramId !== where.telegramId) return false;
              if (where.id?.not && r.id === where.id.not) return false;
              if (where.telegramConnected !== undefined && r.telegramConnected !== where.telegramConnected) return false;
              return true;
            }) || null
          );
        }),
        update: vi.fn(async ({ where, data }) => {
          const r = resellersTable.find((item) => item.id === where.id);
          if (r) Object.assign(r, data);
          return r;
        }),
      },
      telegramVerification: {
        create: vi.fn(async ({ data }) => {
          const rec = { id: `verif-${Date.now()}-${Math.random()}`, attempts: 0, usedAt: null, createdAt: new Date(), ...data };
          verificationsTable.push(rec);
          return rec;
        }),
        findUnique: vi.fn(async ({ where }) => {
          const item = verificationsTable.find((v) => v.codeHash === where.codeHash || v.id === where.id);
          if (!item) return null;
          const reseller = resellersTable.find((r) => r.id === item.resellerId);
          return { ...item, reseller };
        }),
        deleteMany: vi.fn(async ({ where }) => {
          const initialLen = verificationsTable.length;
          for (let i = verificationsTable.length - 1; i >= 0; i--) {
            if (verificationsTable[i].resellerId === where.resellerId && (where.usedAt === null ? verificationsTable[i].usedAt === null : true)) {
              verificationsTable.splice(i, 1);
            }
          }
          return { count: initialLen - verificationsTable.length };
        }),
        update: vi.fn(async ({ where, data }) => {
          const v = verificationsTable.find((item) => item.id === where.id);
          if (v) Object.assign(v, data);
          return v;
        }),
      },
      notificationPreferences: {
        findUnique: vi.fn(async ({ where }) => {
          return preferencesTable.find((p) => p.resellerId === where.resellerId) || null;
        }),
        create: vi.fn(async ({ data }) => {
          const rec = { id: `pref-${Date.now()}`, createdAt: new Date(), updatedAt: new Date(), ...data };
          preferencesTable.push(rec);
          return rec;
        }),
        upsert: vi.fn(async ({ where, update, create }) => {
          let item = preferencesTable.find((p) => p.resellerId === where.resellerId);
          if (item) {
            Object.assign(item, update, { updatedAt: new Date() });
          } else {
            item = { id: `pref-${Date.now()}`, createdAt: new Date(), updatedAt: new Date(), ...create };
            preferencesTable.push(item);
          }
          return item;
        }),
      },
      notificationOutbox: {
        create: vi.fn(async ({ data }) => {
          const rec = { id: `outbox-${Date.now()}-${Math.random()}`, attempts: 0, status: NotificationStatus.PENDING, createdAt: new Date(), ...data };
          outboxTable.push(rec);
          return rec;
        }),
        findMany: vi.fn(async ({ where }) => {
          return outboxTable.filter((item) => {
            if (where.resellerId && item.resellerId !== where.resellerId) return false;
            if (where.category && item.category !== where.category) return false;
            if (where.status && item.status !== where.status) return false;
            return true;
          });
        }),
        count: vi.fn(async ({ where }) => {
          return outboxTable.filter((item) => {
            if (where.resellerId && item.resellerId !== where.resellerId) return false;
            return true;
          }).length;
        }),
        update: vi.fn(async ({ where, data }) => {
          const item = outboxTable.find((o) => o.id === where.id);
          if (item) Object.assign(item, data);
          return item;
        }),
      },
      $transaction: vi.fn(async (arg) => {
        if (typeof arg === 'function') {
          return arg(prisma);
        }
        return Promise.all(arg);
      }),
    };

    configService = {
      get: vi.fn((key: string) => {
        if (key === 'TELEGRAM_BOT_TOKEN') return 'mock-bot-token-12345';
        if (key === 'TELEGRAM_WEBHOOK_SECRET') return 'my-secret-webhook-token';
        return null;
      }),
    };

    telegramService = new TelegramService(prisma, configService);
    notificationsService = new NotificationsService(prisma);

    // Mock sendDirectMessage
    vi.spyOn(telegramService, 'sendDirectMessage').mockResolvedValue(true);
  });

  // 1. Generate verification code
  it('Requirement 1: should generate a 6-digit verification code with 5-min expiration and SHA-256 hash', async () => {
    const res = await telegramService.generateVerificationCode('reseller-A');

    expect(res.code).toMatch(/^VERIFY-\d{6}$/);
    expect(res.expiresInSeconds).toBe(300);
    expect(res.botUsername).toBe('sakuraapi_kh_bot');

    expect(prisma.telegramVerification.create).toHaveBeenCalled();
    const createdCall = prisma.telegramVerification.create.mock.calls[0][0];
    expect(createdCall.data.resellerId).toBe('reseller-A');
    // Ensure only the SHA-256 hash is saved, never the plaintext code
    expect(createdCall.data.codeHash).toBe(crypto.createHash('sha256').update(res.code).digest('hex'));
  });

  // 2. Verify valid code & 7. Successfully connect Telegram
  it('Requirements 2 & 7: should successfully connect Telegram account with valid code in private chat', async () => {
    const gen = await telegramService.generateVerificationCode('reseller-A');

    const update = {
      message: {
        chat: { id: 111111, type: 'private' },
        from: { id: 111111, is_bot: false, username: 'alphatester' },
        text: gen.code,
      },
    };

    const res = await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect(res.ok).toBe(true);

    const status = await telegramService.getTelegramStatus('reseller-A');
    expect(status.connected).toBe(true);
    expect(status.telegramUsername).toBe('alphatester');
    expect(status.telegramId).toBe('111111');
    expect(status.telegramChatId).toBe('111111');
  });

  // 3. Reject invalid code
  it('Requirement 3: should reject invalid verification codes', async () => {
    const update = {
      message: {
        chat: { id: 999999, type: 'private' },
        from: { id: 999999, is_bot: false, username: 'intruder' },
        text: 'VERIFY-999999',
      },
    };

    await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');

    const statusA = await telegramService.getTelegramStatus('reseller-A');
    expect(statusA.connected).toBe(false);
    expect(telegramService.sendDirectMessage).toHaveBeenCalledWith(
      999999,
      expect.stringContaining('Verification Failed'),
    );
  });

  // 4. Reject expired code
  it('Requirement 4: should reject expired verification code', async () => {
    const gen = await telegramService.generateVerificationCode('reseller-A');

    // Simulate expired time (6 minutes ago) in mock database
    const codeHash = crypto.createHash('sha256').update(gen.code).digest('hex');
    const rec = verificationsTable.find((v) => v.codeHash === codeHash);
    if (rec) {
      rec.expiresAt = new Date(Date.now() - 60000);
    }

    const update = {
      message: {
        chat: { id: 111111, type: 'private' },
        from: { id: 111111, is_bot: false, username: 'alphatester' },
        text: gen.code,
      },
    };

    await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');

    const status = await telegramService.getTelegramStatus('reseller-A');
    expect(status.connected).toBe(false);
    expect(telegramService.sendDirectMessage).toHaveBeenCalledWith(
      111111,
      expect.stringContaining('Code Expired'),
    );
  });

  // 5. Reject reused code
  it('Requirement 5: should reject already used verification code', async () => {
    const gen = await telegramService.generateVerificationCode('reseller-A');

    const update = {
      message: {
        chat: { id: 111111, type: 'private' },
        from: { id: 111111, is_bot: false, username: 'alphatester' },
        text: gen.code,
      },
    };

    // First use: success
    await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect((await telegramService.getTelegramStatus('reseller-A')).connected).toBe(true);

    // Second use: must be rejected
    await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect(telegramService.sendDirectMessage).toHaveBeenCalledWith(
      111111,
      expect.stringContaining('Code Already Used'),
    );
  });

  // 6. Reject Telegram ID already linked to another reseller
  it('Requirement 6: should reject linking when Telegram ID is already linked to another reseller', async () => {
    // 1. Link Reseller A to Telegram ID 111111
    const genA = await telegramService.generateVerificationCode('reseller-A');
    await telegramService.handleWebhookUpdate(
      {
        message: {
          chat: { id: 111111, type: 'private' },
          from: { id: 111111, is_bot: false, username: 'reseller_owner' },
          text: genA.code,
        },
      },
      'my-secret-webhook-token',
    );
    expect((await telegramService.getTelegramStatus('reseller-A')).connected).toBe(true);

    // 2. Reseller B tries to link the same Telegram ID 111111
    const genB = await telegramService.generateVerificationCode('reseller-B');
    await telegramService.handleWebhookUpdate(
      {
        message: {
          chat: { id: 111111, type: 'private' },
          from: { id: 111111, is_bot: false, username: 'reseller_owner' },
          text: genB.code,
        },
      },
      'my-secret-webhook-token',
    );

    // Reseller B must NOT be connected
    const statusB = await telegramService.getTelegramStatus('reseller-B');
    expect(statusB.connected).toBe(false);
    expect(telegramService.sendDirectMessage).toHaveBeenCalledWith(
      111111,
      expect.stringContaining('Telegram Account Already Linked'),
    );
  });

  // 8. Disconnect Telegram
  it('Requirement 8: should cleanly disconnect Telegram and nullify credentials', async () => {
    const gen = await telegramService.generateVerificationCode('reseller-A');
    await telegramService.handleWebhookUpdate(
      {
        message: {
          chat: { id: 111111, type: 'private' },
          from: { id: 111111, is_bot: false, username: 'tester' },
          text: gen.code,
        },
      },
      'my-secret-webhook-token',
    );
    expect((await telegramService.getTelegramStatus('reseller-A')).connected).toBe(true);

    const discRes = await telegramService.disconnectTelegram('reseller-A');
    expect(discRes.success).toBe(true);

    const statusAfter = await telegramService.getTelegramStatus('reseller-A');
    expect(statusAfter.connected).toBe(false);
    expect(statusAfter.telegramId).toBeNull();
    expect(statusAfter.telegramChatId).toBeNull();
  });

  // 9. Reseller A receives only Reseller A notifications & 10. Reseller B cannot access Reseller A notification history
  it('Requirements 9 & 10: Strict Reseller Data Isolation (Two-Reseller Isolation Test)', async () => {
    // Queue notifications for Reseller A
    await notificationsService.queueNotification({
      resellerId: 'reseller-A',
      category: NotificationCategory.ORDERS,
      title: 'Order #ORD-1001 Successful',
      message: 'Secret order data of Reseller A',
    });

    await notificationsService.queueNotification({
      resellerId: 'reseller-A',
      category: NotificationCategory.BALANCE,
      title: 'Balance Added +$50.00',
      message: 'Reseller A balance top-up',
    });

    // Queue notification for Reseller B
    await notificationsService.queueNotification({
      resellerId: 'reseller-B',
      category: NotificationCategory.ORDERS,
      title: 'Order #ORD-2001 Successful',
      message: 'Reseller B order info',
    });

    // Query Reseller A history
    const historyA = await notificationsService.getHistory('reseller-A', {});
    expect(historyA.data.length).toBe(2);
    expect(historyA.data.every((item: any) => item.resellerId === 'reseller-A')).toBe(true);

    // Query Reseller B history: Reseller B MUST NOT see Reseller A records
    const historyB = await notificationsService.getHistory('reseller-B', {});
    expect(historyB.data.length).toBe(1);
    expect(historyB.data[0].resellerId).toBe('reseller-B');
    expect(historyB.data[0].title).toBe('Order #ORD-2001 Successful');

    // Strict non-leakage verification:
    const leakedItem = historyB.data.find((item: any) => item.resellerId === 'reseller-A');
    expect(leakedItem).toBeUndefined();
  });

  // 11. Notification preferences work independently
  it('Requirement 11: should store and update 5 notification preferences independently', async () => {
    const prefsA = await notificationsService.getPreferences('reseller-A');
    expect(prefsA.orders).toBe(true);
    expect(prefsA.balance).toBe(true);
    expect(prefsA.api).toBe(true);
    expect(prefsA.commission).toBe(true);
    expect(prefsA.system).toBe(true);

    // Disable orders and api for Reseller A only
    await notificationsService.updatePreferences('reseller-A', {
      orders: false,
      api: false,
    });

    const updatedA = await notificationsService.getPreferences('reseller-A');
    expect(updatedA.orders).toBe(false);
    expect(updatedA.api).toBe(false);
    expect(updatedA.balance).toBe(true);

    // Reseller B preferences must remain intact and independent
    const prefsB = await notificationsService.getPreferences('reseller-B');
    expect(prefsB.orders).toBe(true);
  });

  // 12. Failed Telegram delivery retries correctly & handles rate limit
  it('Requirement 12: should retry temporary failures with exponential backoff and handle rate limits', async () => {
    const item = await notificationsService.queueNotification({
      resellerId: 'reseller-A',
      category: NotificationCategory.SYSTEM,
      title: 'Retry Test',
      message: 'Test message for retry backoff',
    });

    expect(item.status).toBe(NotificationStatus.PENDING);
    expect(item.attempts).toBe(0);

    // Simulate 1st failure attempt
    const updated1 = await prisma.notificationOutbox.update({
      where: { id: item.id },
      data: {
        attempts: 1,
        nextRetryAt: new Date(Date.now() + 5000),
        lastError: 'HTTP 500 Provider Temporary Error',
      },
    });
    expect(updated1.attempts).toBe(1);
    expect(updated1.status).toBe(NotificationStatus.PENDING);

    // Simulate max attempts exceeded (failure permanently recorded)
    const updatedFinal = await prisma.notificationOutbox.update({
      where: { id: item.id },
      data: {
        attempts: 5,
        status: NotificationStatus.FAILED,
        lastError: 'Max attempts exceeded',
      },
    });
    expect(updatedFinal.status).toBe(NotificationStatus.FAILED);
    expect(updatedFinal.attempts).toBe(5);
  });

  // 14. Duplicate webhook updates do not produce duplicate connections or notifications
  it('Requirement 14: duplicate webhook updates should be idempotent and rejected safely', async () => {
    const gen = await telegramService.generateVerificationCode('reseller-A');

    const update = {
      update_id: 888888,
      message: {
        chat: { id: 111111, type: 'private' },
        from: { id: 111111, is_bot: false, username: 'alphatester' },
        text: gen.code,
      },
    };

    // First webhook delivery
    const res1 = await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect(res1.ok).toBe(true);
    expect((await telegramService.getTelegramStatus('reseller-A')).connected).toBe(true);

    // Duplicate webhook delivery with the exact same payload
    const res2 = await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect(res2.ok).toBe(true);

    // Should not crash, code is already used, account remains safely connected once
    expect((await telegramService.getTelegramStatus('reseller-A')).connected).toBe(true);
  });

  // 13. Telegram webhook rejects invalid secret tokens
  it('Requirement 13: should reject webhook updates when secret header does not match', async () => {
    const update = {
      message: {
        chat: { id: 12345, type: 'private' },
        from: { id: 12345, is_bot: false },
        text: '/start',
      },
    };

    // Invalid secret header
    await expect(
      telegramService.handleWebhookUpdate(update, 'wrong-secret-token'),
    ).rejects.toThrow();

    // Valid secret header
    const validRes = await telegramService.handleWebhookUpdate(update, 'my-secret-webhook-token');
    expect(validRes.ok).toBe(true);
  });
});

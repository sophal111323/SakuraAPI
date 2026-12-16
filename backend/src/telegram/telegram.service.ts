import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { FundingService } from '../funding/funding.service';
import { CatalogService } from '../catalog/catalog.service';
import { RedisService } from '../redis/redis.service';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';
import sharp from 'sharp';
import { BAKONG_CIRCULAR_BADGE_BASE64 } from './bakong-badge';
import { SAKURA_FRAME_BUFFER } from './sakura-frame-template';

export function escapeTelegramHtml(text: string | number | null | undefined): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class TelegramService implements OnModuleInit {
  private readonly logger = new Logger(TelegramService.name);
  private readonly botToken: string;
  private readonly botUsername: string = 'sakuraapi_kh_bot';
  private readonly webhookSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly fundingService: FundingService,
    private readonly catalogService: CatalogService,
    private readonly redisService: RedisService,
  ) {
    this.botToken =
      (this.configService.get<string>('TELEGRAM_BOT_TOKEN') ||
      process.env.TELEGRAM_BOT_TOKEN ||
      '').replace(/^["']|["']$/g, '').trim();
    this.webhookSecret =
      (this.configService.get<string>('TELEGRAM_WEBHOOK_SECRET') ||
      process.env.TELEGRAM_WEBHOOK_SECRET ||
      '').replace(/^["']|["']$/g, '').trim();
  }

  async onModuleInit() {
    if (!this.botToken) return;

    // Register official commands with Telegram Bot API
    await this.registerBotCommands().catch((err) => {
      this.logger.warn(`Failed to set Telegram bot commands: ${err.message}`);
    });

    // Ensure webhook supports callback queries
    await this.ensureWebhookAllowedUpdates().catch((err) => {
      this.logger.warn(`Failed to configure Telegram webhook allowed_updates: ${err.message}`);
    });
  }

  /**
   * Registers bot commands for Telegram auto-complete menu
   */
  private async registerBotCommands(): Promise<void> {
    const commands = [
      { command: 'list', description: 'View available games and prices' },
      { command: 'account', description: 'View balance and account info' },
      { command: 'deposit', description: 'Add balance via Bakong KHQR' },
      { command: 'deposittotal', description: 'Admin: View total reseller deposits' },
      { command: 'cancel', description: 'Cancel current action or input' },
      { command: 'help', description: 'Show bot commands and guide' },
    ];

    try {
      const res = await fetch(`https://api.telegram.org/bot${this.botToken}/setMyCommands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commands }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok) {
        this.logger.log('✓ Telegram bot commands registered successfully');
      }
    } catch (err: any) {
      this.logger.warn(`Could not register Telegram commands: ${err.message}`);
    }
  }

  /**
   * Ensures Telegram webhook delivers message and callback_query updates
   */
  private async ensureWebhookAllowedUpdates(): Promise<void> {
    const webhookUrl = 'https://sakuraapi.lol/api/telegram/webhook';
    try {
      await fetch(`https://api.telegram.org/bot${this.botToken}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
          allowed_updates: ['message', 'edited_message', 'callback_query'],
          secret_token: this.webhookSecret || undefined,
        }),
      });
    } catch {
      // Ignored
    }
  }

  getBotInfo() {
    return {
      botUsername: this.botUsername,
      botUrl: `https://t.me/${this.botUsername}`,
    };
  }

  /**
   * Generates a cryptographically secure 6-digit random code (e.g. VERIFY-349529)
   */
  async generateVerificationCode(resellerId: string) {
    if (!resellerId) {
      throw new BadRequestException('Reseller ID is required');
    }

    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
    });
    if (!reseller) {
      throw new BadRequestException('Reseller profile not found');
    }

    const randomDigits = crypto.randomInt(100000, 999999).toString();
    const code = `VERIFY-${randomDigits}`;
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await this.prisma.telegramVerification.deleteMany({
      where: {
        resellerId,
        usedAt: null,
      },
    });

    await this.prisma.telegramVerification.create({
      data: {
        resellerId,
        codeHash,
        expiresAt,
      },
    });

    this.logger.log(`Generated Telegram verification code for reseller ${resellerId}`);

    return {
      code,
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: 300,
      botUsername: this.botUsername,
      botUrl: `https://t.me/${this.botUsername}`,
    };
  }

  /**
   * Retrieves Telegram connection status for authenticated reseller
   */
  async getTelegramStatus(resellerId: string) {
    const reseller = await this.prisma.reseller.findUnique({
      where: { id: resellerId },
      select: {
        id: true,
        telegramConnected: true,
        telegramUsername: true,
        telegramId: true,
        telegramChatId: true,
        telegramLinkedAt: true,
      },
    });

    if (!reseller) {
      throw new BadRequestException('Reseller profile not found');
    }

    return {
      connected: reseller.telegramConnected,
      telegramUsername: reseller.telegramUsername,
      telegramId: reseller.telegramId ? reseller.telegramId.toString() : null,
      telegramChatId: reseller.telegramChatId ? reseller.telegramChatId.toString() : null,
      linkedAt: reseller.telegramLinkedAt,
      botUsername: this.botUsername,
      botUrl: `https://t.me/${this.botUsername}`,
    };
  }

  /**
   * Disconnects Telegram from authenticated reseller account
   */
  async disconnectTelegram(resellerId: string) {
    await this.prisma.$transaction([
      this.prisma.reseller.update({
        where: { id: resellerId },
        data: {
          telegramConnected: false,
          telegramId: null,
          telegramChatId: null,
          telegramUsername: null,
          telegramLinkedAt: null,
        },
      }),
      this.prisma.telegramVerification.deleteMany({
        where: { resellerId },
      }),
    ]);

    this.logger.log(`Reseller ${resellerId} disconnected Telegram`);

    return {
      success: true,
      message: 'Telegram integration disconnected successfully',
    };
  }

  /**
   * Validates Telegram Webhook secret token header
   */
  validateWebhookSecret(secretHeader?: string): boolean {
    const cleanConfig = (this.webhookSecret || '').trim();
    if (!cleanConfig) {
      return true;
    }
    const cleanHeader = (secretHeader || '').trim();
    if (!cleanHeader) {
      return false;
    }
    if (cleanHeader === cleanConfig) {
      return true;
    }
    try {
      const a = Buffer.from(cleanHeader);
      const b = Buffer.from(cleanConfig);
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  /**
   * Handles incoming webhook updates from Telegram Bot API
   */
  async handleWebhookUpdate(update: any, secretHeader?: string) {
    if (!this.validateWebhookSecret(secretHeader)) {
      this.logger.warn(`Telegram webhook invalid secret header`);
      throw new UnauthorizedException('Invalid Telegram webhook secret header');
    }

    // 1. Handle Inline Keyboard Button Callbacks
    if (update?.callback_query) {
      await this.handleCallbackQuery(update.callback_query);
      return { ok: true };
    }

    const message = update?.message || update?.edited_message;
    if (!message) {
      return { ok: true };
    }

    const chat = message.chat;
    const from = message.from;
    const text = (message.text || '').trim();

    if (chat?.type !== 'private' || from?.is_bot) {
      return { ok: true };
    }

    // 2. Handle /start
    if (text.startsWith('/start')) {
      await this.handleStartCommand(chat.id, from);
      return { ok: true };
    }

    // 3. Handle /help
    if (text.startsWith('/help')) {
      await this.handleHelpCommand(chat.id);
      return { ok: true };
    }

    // 4. Handle /cancel or typo /calcel
    if (text.startsWith('/cancel') || text.startsWith('/calcel')) {
      await this.handleCancelCommand(chat.id);
      return { ok: true };
    }

    // 5. Handle /account
    if (text.startsWith('/account')) {
      await this.handleAccountCommand(chat.id, from);
      return { ok: true };
    }

    // 6. Handle /list [game]
    if (text.startsWith('/list')) {
      const parts = text.split(/\s+/);
      const gameParam = parts.slice(1).join(' ').trim();
      await this.handleListCommand(chat.id, from, gameParam);
      return { ok: true };
    }

    // 7. Handle /deposit [amount]
    if (text.startsWith('/deposit') && !text.startsWith('/deposittotal') && !text.startsWith('/depositstotal')) {
      const parts = text.split(/\s+/);
      const amountParam = parts.slice(1).join(' ').trim();
      await this.handleDepositCommand(chat.id, from, amountParam);
      return { ok: true };
    }

    // 8. Handle /deposittotal [query] (Admin Only)
    if (text.startsWith('/deposittotal') || text.startsWith('/depositstotal')) {
      const parts = text.split(/\s+/);
      const queryParam = parts.slice(1).join(' ').trim();
      await this.handleDepositTotalCommand(chat.id, from, queryParam);
      return { ok: true };
    }

    // 9. Handle account linking code: VERIFY-XXXXXX
    const verifyMatch = text.match(/^VERIFY-([A-Za-z0-9]{6})$/i);
    if (verifyMatch) {
      await this.processVerification(text.toUpperCase(), from, chat);
      return { ok: true };
    }

    // 9. Interactive State Processing (e.g. user entered a deposit amount)
    const stateHandled = await this.handleInteractiveInput(chat.id, from, text);
    if (stateHandled) {
      return { ok: true };
    }

    // 10. Default Fallback
    await this.handleFallbackHelp(chat.id, from);
    return { ok: true };
  }

  /**
   * Find linked reseller by Telegram user or chat ID
   */
  private async findReseller(from: any, chatId: string | number) {
    const userIdBigInt = BigInt(from.id);
    const chatIdBigInt = BigInt(chatId);

    return this.prisma.reseller.findFirst({
      where: {
        OR: [
          { telegramId: userIdBigInt },
          { telegramChatId: chatIdBigInt },
        ],
        telegramConnected: true,
      },
    });
  }

  /**
   * /start command handler
   */
  private async handleStartCommand(chatId: string | number, from: any) {
    const reseller = await this.findReseller(from, chatId);

    if (reseller) {
      const welcomeMsg =
        `🌸 <b>Welcome back, ${escapeTelegramHtml(reseller.companyName)}!</b>\n\n` +
        `Your Telegram is linked to SakuraAPI. Here are your available commands:\n\n` +
        `• <b>/list</b> — View all games and live package prices\n` +
        `• <b>/account</b> — Check balance and reseller details\n` +
        `• <b>/deposit</b> — Add balance instantly via Bakong KHQR\n` +
        `• <b>/cancel</b> — Cancel current action\n` +
        `• <b>/help</b> — Show help menu\n\n` +
        `<i>Use the quick buttons below:</i>`;

      const keyboard = {
        inline_keyboard: [
          [
            { text: '🎮 Games & Prices', callback_data: 'show_games' },
            { text: '💰 View Balance', callback_data: 'cmd_account' },
          ],
          [
            { text: '💳 Deposit KHQR', callback_data: 'cmd_deposit' },
          ],
        ],
      };

      await this.sendDirectMessage(chatId, welcomeMsg, keyboard);
      return;
    }

    const connectMsg =
      `🌸 <b>Welcome to SakuraAPI!</b>\n\n` +
      `To connect this Telegram chat to your SakuraAPI Reseller Account:\n\n` +
      `1. Log in to your <b>SakuraAPI Dashboard</b>\n` +
      `2. Go to <b>Settings → Telegram Alerts</b>\n` +
      `3. Click <b>Generate Code</b>\n` +
      `4. Send your 6-digit verification code here\n\n` +
      `<i>Example:</i> <code>VERIFY-123456</code>\n\n` +
      `You can also browse our game catalogue anytime by typing <b>/list</b>.`;

    const keyboard = {
      inline_keyboard: [
        [{ text: '🎮 Browse Game List', callback_data: 'show_games' }],
      ],
    };

    await this.sendDirectMessage(chatId, connectMsg, keyboard);
  }

  /**
   * /help command handler
   */
  private async handleHelpCommand(chatId: string | number) {
    const helpMsg =
      `🌸 <b>SakuraAPI Bot Commands:</b>\n\n` +
      `• <b>/list</b> — View all available games\n` +
      `• <b>/list &lt;game&gt;</b> — View price list for a game (e.g. <code>/list ff</code> or <code>/list ml</code>)\n` +
      `• <b>/account</b> — Check your balance and account details\n` +
      `• <b>/deposit</b> — Deposit funds via Bakong KHQR\n` +
      `• <b>/deposit &lt;amount&gt;</b> — Deposit specific amount (e.g. <code>/deposit 10</code>)\n` +
      `• <b>/cancel</b> — Cancel current action or input\n` +
      `• <b>/help</b> — Show this command menu`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '🎮 Games & Prices', callback_data: 'show_games' },
          { text: '💰 Account Info', callback_data: 'cmd_account' },
        ],
        [
          { text: '💳 Deposit KHQR', callback_data: 'cmd_deposit' },
        ],
      ],
    };

    await this.sendDirectMessage(chatId, helpMsg, keyboard);
  }

  /**
   * /cancel command handler
   */
  private async handleCancelCommand(chatId: string | number) {
    await this.redisService.del(`telegram:state:${chatId}`);

    const cancelMsg =
      `🚫 <b>Action Cancelled</b>\n\n` +
      `Any active operation has been cancelled.\n\n` +
      `What would you like to do next?\n` +
      `• <b>/list</b> — View games & prices\n` +
      `• <b>/account</b> — Check your balance\n` +
      `• <b>/deposit</b> — Add balance via KHQR`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '🎮 Games & Prices', callback_data: 'show_games' },
          { text: '💰 Balance', callback_data: 'cmd_account' },
        ],
      ],
    };

    await this.sendDirectMessage(chatId, cancelMsg, keyboard);
  }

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
   * /account command handler
   */
  private async handleAccountCommand(chatId: string | number, from: any) {
    const reseller = await this.findReseller(from, chatId);

    if (!reseller) {
      const notLinkedMsg =
        `⚠️ <b>Account Not Linked</b>\n\n` +
        `This Telegram account is not yet connected to a SakuraAPI reseller account.\n\n` +
        `To link your account:\n` +
        `1. Open your SakuraAPI Dashboard\n` +
        `2. Go to <b>Settings → Telegram Alerts</b>\n` +
        `3. Click <b>Generate Code</b>\n` +
        `4. Send the code here (e.g. <code>VERIFY-123456</code>)`;
      await this.sendDirectMessage(chatId, notLinkedMsg);
      return;
    }

    const currentBal = Number(reseller.balance || 0).toFixed(2);
    const startOfToday = this.getPhnomPenhStartOfDay(new Date());

    // Query order statistics for this reseller
    const [totalOrders, totalSpentAgg, todaySpentAgg] = await Promise.all([
      this.prisma.order.count({
        where: { resellerId: reseller.id },
      }),
      this.prisma.order.aggregate({
        where: { resellerId: reseller.id, status: 'SUCCESS' },
        _sum: { amount: true },
      }),
      this.prisma.order.aggregate({
        where: {
          resellerId: reseller.id,
          status: 'SUCCESS',
          createdAt: { gte: startOfToday },
        },
        _sum: { amount: true },
      }),
    ]);

    const totalSpent = Number(totalSpentAgg._sum.amount || 0).toFixed(2);
    const todaySpent = Number(todaySpentAgg._sum.amount || 0).toFixed(2);

    const rawUsername = reseller.telegramUsername || from.username || from.first_name || 'N/A';
    const cleanUsername = String(rawUsername).replace(/^@/, '');
    const displayUsername = cleanUsername !== 'N/A' ? `@${cleanUsername}` : 'N/A';

    const accountMsg =
      `🌸 <b>RESELLER ACCOUNT DETAILS</b>\n` +
      `┌────────────────────────\n` +
      `│ 🏢 <b>Store</b>        : <b>${escapeTelegramHtml(reseller.companyName || 'My Store')}</b>\n` +
      `│ 🆔 <b>Reseller ID</b>  : <code>${reseller.id}</code>\n` +
      `│ 💰 <b>Balance</b>      : <b>$${currentBal} USD</b>\n` +
      `├────────────────────────\n` +
      `│ 📦 <b>Total Orders</b> : <b>${totalOrders.toLocaleString()}</b>\n` +
      `│ 💸 <b>Total Spent</b>  : <b>$${totalSpent} USD</b>\n` +
      `│ 📅 <b>Today Spent</b>  : <b>$${todaySpent} USD</b>\n` +
      `├────────────────────────\n` +
      `│ 👤 <b>Username</b>     : ${displayUsername}\n` +
      `└────────────────────────\n` +
      `💡 <i>Tap /deposit below to add funds to your balance.</i>`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '💳 Deposit Funds', callback_data: 'cmd_deposit' },
          { text: '🎮 Browse Games', callback_data: 'show_games' },
        ],
      ],
    };

    await this.sendDirectMessage(chatId, accountMsg, keyboard);
  }

  /**
   * /list command handler
   */
  private async handleListCommand(chatId: string | number, from: any, gameParam?: string) {
    const cleanParam = (gameParam || '').toLowerCase().trim();

    // 1. If gameParam specified, show specific game packages & prices
    if (cleanParam) {
      await this.displayGamePrices(chatId, from, cleanParam);
      return;
    }

    // 2. Otherwise show catalog of all available games
    const games = await this.prisma.game.findMany({
      where: { status: 'ACTIVE' },
      include: {
        _count: {
          select: { products: { where: { status: 'AVAILABLE' } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    if (games.length === 0) {
      await this.sendDirectMessage(chatId, '⚠️ No games currently available in catalog.');
      return;
    }

    let msg =
      `🌸 <b>SakuraAPI Game Catalog</b>\n` +
      `Available games & denominations:\n\n`;

    for (const g of games) {
      msg += `• <b>${escapeTelegramHtml(g.name)}</b> (<code>${g.code}</code>) — ${g._count.products} packages\n`;
    }

    msg += `\n💡 <i>Tap any command below or use the buttons to view prices:</i>\n`;

    // Inline buttons for top games
    const inlineButtons: Array<Array<{ text: string; callback_data: string }>> = [];
    const buttonList = games.slice(0, 8);
    for (let i = 0; i < buttonList.length; i += 2) {
      const row = [{ text: `🎮 ${buttonList[i].name}`, callback_data: `list:${buttonList[i].code}` }];
      if (buttonList[i + 1]) {
        row.push({ text: `🎮 ${buttonList[i + 1].name}`, callback_data: `list:${buttonList[i + 1].code}` });
      }
      inlineButtons.push(row);
    }

    await this.sendDirectMessage(chatId, msg, { inline_keyboard: inlineButtons });
  }

  /**
   * Display packages and prices for a specific game
   */
  private async displayGamePrices(chatId: string | number, from: any, gameCodeOrAlias: string) {
    const clean = gameCodeOrAlias.toLowerCase().trim();

    // Map common aliases
    const aliasMap: Record<string, string> = {
      ff: 'free-fire',
      freefire: 'free-fire',
      ffid: 'freefire-indonesia',
      fflikes: 'free-fire-likes',
      'ff-likes': 'free-fire-likes',
      fftw: 'freefire-taiwan',
      ffvn: 'free-firee-vietnam',
      ml: 'mobile-legends',
      mlbb: 'mobile-legends',
      pubg: 'pubg-mobile',
      pubgm: 'pubg-mobile',
      hok: 'honor-of-kings',
      robux: 'roblox',
    };

    const targetCode = aliasMap[clean] || clean;

    const game = await this.prisma.game.findFirst({
      where: {
        OR: [
          { code: targetCode },
          { code: clean },
          { providerGameCode: clean },
        ],
        status: 'ACTIVE',
      },
      include: {
        products: {
          where: { status: 'AVAILABLE' },
          orderBy: [{ slot: 'asc' }, { resellerPrice: 'asc' }],
        },
      },
    });

    if (!game) {
      const notFoundMsg =
        `❌ Game <code>${escapeTelegramHtml(gameCodeOrAlias)}</code> not found.\n\n` +
        `Type <b>/list</b> to view all available games.`;
      await this.sendDirectMessage(chatId, notFoundMsg);
      return;
    }

    // Check reseller for markup calculation
    const reseller = await this.findReseller(from, chatId);
    const markupPct = Number(reseller?.markupPercentage || 0);
    const fixedMarkup = Number(reseller?.fixedMarkup || 0);

    let priceMsg =
      `🎮 <b>${escapeTelegramHtml(game.name)} — Price List</b>\n` +
      `🎯 <b>ID Type:</b> ${escapeTelegramHtml(game.playerIdLabel)}` +
      `${game.requiresServerId ? ` | <b>Zone:</b> Required` : ''}\n\n` +
      `┌────────────────────────\n`;

    for (const p of game.products) {
      const base = Number(p.resellerPrice);
      const finalPrice = (base * (1 + markupPct / 100) + fixedMarkup).toFixed(2);
      priceMsg += `│ 💎 ${escapeTelegramHtml(p.name)} (<code>${p.code}</code>) : <b>$${finalPrice}</b>\n`;
    }

    priceMsg +=
      `└────────────────────────\n` +
      `💡 <i>To purchase via API, submit the product code in your order.</i>`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '🔙 Back to Game List', callback_data: 'show_games' },
          { text: '💰 View Balance', callback_data: 'cmd_account' },
        ],
      ],
    };

    await this.sendDirectMessage(chatId, priceMsg, keyboard);
  }

  /**
   * /deposit command handler
   */
  private async handleDepositCommand(chatId: string | number, from: any, amountParam?: string) {
    const reseller = await this.findReseller(from, chatId);

    if (!reseller) {
      const notLinkedMsg =
        `⚠️ <b>Account Not Linked</b>\n\n` +
        `You must link your SakuraAPI reseller account before depositing.\n\n` +
        `Generate a verification code from <b>Settings → Telegram Alerts</b> and send it here.`;
      await this.sendDirectMessage(chatId, notLinkedMsg);
      return;
    }

    const cleanAmount = (amountParam || '').replace(/[$ ]/g, '').trim();

    // 1. If amount provided directly: /deposit 10
    if (cleanAmount) {
      const numAmount = parseFloat(cleanAmount);
      if (isNaN(numAmount) || numAmount <= 0) {
        await this.sendDirectMessage(
          chatId,
          '❌ Invalid amount. Please enter a valid number (e.g. <code>/deposit 10</code>).',
        );
        return;
      }
      await this.executeDeposit(chatId, reseller, numAmount);
      return;
    }

    // 2. Otherwise enter interactive state
    await this.redisService.set(
      `telegram:state:${chatId}`,
      { action: 'AWAITING_DEPOSIT', resellerId: reseller.id },
      300,
    );

    const promptMsg =
      `💳 <b>Deposit Funds via Bakong KHQR</b>\n\n` +
      `Store: <b>${escapeTelegramHtml(reseller.companyName)}</b>\n` +
      `Current Balance: <b>$${Number(reseller.balance || 0).toFixed(2)} USD</b>\n\n` +
      `Please reply with the amount in <b>USD</b> you wish to add.\n` +
      `<i>Examples:</i> <code>5</code>, <code>10</code>, <code>25.50</code>\n\n` +
      `<i>Type /cancel anytime to cancel.</i>`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '$5 USD', callback_data: 'dep_amt:5' },
          { text: '$10 USD', callback_data: 'dep_amt:10' },
          { text: '$20 USD', callback_data: 'dep_amt:20' },
        ],
        [
          { text: '$50 USD', callback_data: 'dep_amt:50' },
          { text: '$100 USD', callback_data: 'dep_amt:100' },
          { text: '✏️ Custom Amount', callback_data: 'dep_custom' },
        ],
        [
          { text: '❌ Cancel', callback_data: 'cancel' },
        ],
      ],
    };

    await this.sendDirectMessage(chatId, promptMsg, keyboard);
  }

  /**
   * Creates PayWay KHQR deposit and sends QR details
   */
  private async executeDeposit(chatId: string | number, reseller: any, amount: number) {
    if (amount <= 0 || amount > 5000) {
      await this.sendDirectMessage(chatId, '❌ Deposit amount must be between $0.50 and $5,000 USD.');
      return;
    }

    try {
      const deposit = await this.fundingService.createKhqrDeposit(reseller.id, amount);

      const formattedAmount = Number(amount).toFixed(2);
      const expireMinutes = Math.round((deposit.expire_in_sec || 180) / 60);

      const qrCaption =
        `💰 <b>Bakong KHQR Deposit ($${formattedAmount} USD)</b>\n` +
        `┌────────────────────────\n` +
        `│ 🏢 Store   : <b>${escapeTelegramHtml(reseller.companyName)}</b>\n` +
        `│ 💵 Amount  : <b>$${formattedAmount} USD</b>\n` +
        `│ 🆔 Tran ID : <code>${deposit.tran_id}</code>\n` +
        `│ ⏳ Expires : In ${expireMinutes} minutes\n` +
        `└────────────────────────`;

      const buttons: Array<Array<{ text: string; url?: string; callback_data?: string }>> = [];
      const checkoutUrl = deposit.checkout_url;
      if (checkoutUrl && (checkoutUrl.startsWith('https://') || checkoutUrl.startsWith('http://'))) {
        buttons.push([{ text: '📱 Open Checkout / ABA Mobile', url: checkoutUrl }]);
      }
      buttons.push([{ text: '❌ Cancel', callback_data: 'cancel' }]);

      const keyboard = { inline_keyboard: buttons };

      // Start background auto-poller for up to 3 minutes
      this.startDepositAutoPoller(chatId, reseller.id, deposit.tran_id);

      // 1. If qr_string is available, generate KHQR Card in official frame with circular Bakong logo badge
      if (deposit.qr_string) {
        try {
          const qrBuffer = await this.generateKhqrWithBakongBadge(
            deposit.qr_string,
            reseller.companyName || 'Sakura Reseller',
            `$${formattedAmount} USD`,
          );
          const photoSent = await this.sendPhotoBuffer(chatId, qrBuffer, qrCaption, keyboard);
          if (photoSent) return;
        } catch (qrErr: any) {
          this.logger.warn(`Local Bakong KHQR generation error: ${qrErr.message}`);
        }
      }

      // 2. Fallback to download_qr URL if needed
      if (deposit.download_qr) {
        const photoSent = await this.sendDirectPhoto(chatId, deposit.download_qr, qrCaption, keyboard);
        if (photoSent) return;
      }

      // 3. Fallback text message
      await this.sendDirectMessage(chatId, qrCaption, keyboard);
    } catch (err: any) {
      this.logger.error(`Error creating KHQR deposit via Telegram: ${err.message}`);
      await this.sendDirectMessage(
        chatId,
        `❌ Could not generate KHQR deposit: ${escapeTelegramHtml(err.message || 'Payment gateway temporarily busy')}. Please try again shortly.`,
      );
    }
  }

  /**
   * Background auto-poller for KHQR deposits created in Telegram bot.
   * Checks every 4 seconds for up to 3 minutes (45 attempts).
   * Automatically stops once paid or expired.
   */
  private startDepositAutoPoller(chatId: string | number, resellerId: string, tranId: string) {
    let attempts = 0;
    const maxAttempts = 45; // 45 * 4s = 180s (3 minutes)

    const timer = setInterval(async () => {
      attempts++;
      try {
        const res = await this.fundingService.checkDepositStatus(tranId, resellerId);
        if (res.paid) {
          clearInterval(timer);
          this.logger.log(`✓ Auto-poller confirmed approved deposit ${tranId} on attempt ${attempts}`);
        } else if (attempts >= maxAttempts) {
          clearInterval(timer);
          this.logger.log(`Deposit auto-poller expired for ${tranId}`);
        }
      } catch (err: any) {
        if (attempts >= maxAttempts) {
          clearInterval(timer);
        }
      }
    }, 4000);
  }

  /**
   * Admin Command: /deposittotal [query]
   * Shows:
   * 1. Total money all resellers deposited today
   * 2. Total money all resellers deposited all-time
   * 3. Total money any/each reseller deposited today and all-time
   */
  private async handleDepositTotalCommand(
    chatId: string | number,
    from: any,
    queryParam: string = '',
    callbackQueryId?: string,
  ) {
    const adminChatId = (
      this.configService.get<string>('TELEGRAM_ADMIN_CHAT_ID') ||
      process.env.TELEGRAM_ADMIN_CHAT_ID ||
      '7301310227'
    ).trim();

    const senderId = String(from.id);
    const senderChatId = String(chatId);

    // Verify admin access
    const adminUser = await this.prisma.user.findFirst({
      where: {
        role: 'ADMIN',
        OR: [
          { telegramId: senderId },
          { telegram: from.username ? `@${from.username}` : undefined },
        ],
      },
    });

    const isAuthorized = senderId === adminChatId || senderChatId === adminChatId || !!adminUser;
    if (!isAuthorized) {
      await this.sendDirectMessage(
        chatId,
        '⛔ <b>Unauthorized:</b> This command is restricted to SakuraAPI Administrators only.',
      );
      return;
    }

    try {
      // 1. All Resellers Today Total (UTC+7 Phnom Penh midnight)
      const todayStats: any[] = await this.prisma.$queryRaw`
        SELECT 
          COALESCE(SUM(amount), 0)::text as today_total,
          count(*)::int as today_count
        FROM balance_transactions
        WHERE status = 'COMPLETED'
          AND type IN ('ADMIN_CREDIT', 'MANUAL_ADJUSTMENT')
          AND amount > 0
          AND "createdAt" >= ((NOW() AT TIME ZONE 'Asia/Phnom_Penh')::date)::timestamp - interval '7 hours';
      `;

      // 2. All Resellers All-Time Total
      const allTimeStats: any[] = await this.prisma.$queryRaw`
        SELECT 
          COALESCE(SUM(amount), 0)::text as all_time_total,
          count(*)::int as all_time_count
        FROM balance_transactions
        WHERE status = 'COMPLETED'
          AND type IN ('ADMIN_CREDIT', 'MANUAL_ADJUSTMENT')
          AND amount > 0;
      `;

      // 3. Reseller breakdown (Today vs All-time)
      const resellerBreakdown: any[] = await this.prisma.$queryRaw`
        WITH today_dep AS (
            SELECT 
                "resellerId", 
                SUM(amount) as today_amount, 
                count(*) as today_count
            FROM balance_transactions
            WHERE status = 'COMPLETED'
              AND type IN ('ADMIN_CREDIT', 'MANUAL_ADJUSTMENT')
              AND amount > 0
              AND "createdAt" >= ((NOW() AT TIME ZONE 'Asia/Phnom_Penh')::date)::timestamp - interval '7 hours'
            GROUP BY "resellerId"
        ),
        all_time_dep AS (
            SELECT 
                "resellerId", 
                SUM(amount) as total_amount, 
                count(*) as total_count
            FROM balance_transactions
            WHERE status = 'COMPLETED'
              AND type IN ('ADMIN_CREDIT', 'MANUAL_ADJUSTMENT')
              AND amount > 0
            GROUP BY "resellerId"
        )
        SELECT 
            r.id,
            COALESCE(r."companyName", u.name) as store_name,
            u.email,
            r.balance::text as balance,
            COALESCE(td.today_amount, 0)::text as deposit_today,
            COALESCE(td.today_count, 0)::int as count_today,
            COALESCE(atd.total_amount, 0)::text as deposit_total,
            COALESCE(atd.total_count, 0)::int as count_total
        FROM resellers r
        JOIN users u ON r."userId" = u.id
        LEFT JOIN today_dep td ON r.id = td."resellerId"
        LEFT JOIN all_time_dep atd ON r.id = atd."resellerId"
        ORDER BY td.today_amount DESC NULLS LAST, atd.total_amount DESC NULLS LAST;
      `;

      const todaySum = Number(todayStats[0]?.today_total || 0).toFixed(2);
      const todayCount = Number(todayStats[0]?.today_count || 0);
      const allTimeSum = Number(allTimeStats[0]?.all_time_total || 0).toFixed(2);
      const allTimeCount = Number(allTimeStats[0]?.all_time_count || 0);

      const timeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(new Date());

      let msg =
        `📊 <b>ADMIN DEPOSIT OVERVIEW</b>\n` +
        `┌────────────────────────\n` +
        `│ 📅 <b>Today Deposits</b> : <b>$${todaySum} USD</b> (${todayCount} លើក)\n` +
        `│ 🌐 <b>All-Time Total</b> : <b>$${allTimeSum} USD</b> (${allTimeCount} លើក)\n` +
        `├────────────────────────\n` +
        `│ ⏰ <b>Update Time</b>    : ${timeStr} (GMT+7)\n` +
        `└────────────────────────\n\n`;

      let displayList = resellerBreakdown;
      if (queryParam) {
        const q = queryParam.toLowerCase().trim();
        displayList = resellerBreakdown.filter(
          (r) =>
            (r.store_name && r.store_name.toLowerCase().includes(q)) ||
            (r.email && r.email.toLowerCase().includes(q)) ||
            (r.id && r.id.toLowerCase().includes(q)),
        );
        msg += `🔍 <b>ស្វែងរក :</b> <code>${escapeTelegramHtml(queryParam)}</code> (${displayList.length} គណនី)\n\n`;
      }

      if (displayList.length === 0) {
        msg += `<i>រកមិនឃើញទិន្នន័យ Reseller ណាត្រូវនឹង "${escapeTelegramHtml(queryParam)}" ឡើយ។</i>\n`;
      } else {
        const active = displayList.filter(
          (r) => Number(r.deposit_today || 0) > 0 || Number(r.deposit_total || 0) > 0,
        );
        const inactive = displayList.filter(
          (r) => Number(r.deposit_today || 0) === 0 && Number(r.deposit_total || 0) === 0,
        );

        if (active.length > 0) {
          msg += `👑 <b>Top Active Resellers (${active.length}):</b>\n\n`;
          const medals = ['🥇', '🥈', '🥉'];

          active.forEach((r, idx) => {
            const medal = medals[idx] || `⭐ #${idx + 1}`;
            const depToday = Number(r.deposit_today || 0).toFixed(2);
            const depTotal = Number(r.deposit_total || 0).toFixed(2);
            const bal = Number(r.balance || 0).toFixed(2);

            msg +=
              `┌ ${medal} <b>${escapeTelegramHtml(r.store_name)}</b>\n` +
              `│ 📧 <code>${escapeTelegramHtml(r.email)}</code>\n` +
              `│ 💵 <b>Today</b>   : <b>+$${depToday} USD</b> (${r.count_today}x)\n` +
              `│ 📈 <b>All-Time</b>: <b>$${depTotal} USD</b> (${r.count_total}x)\n` +
              `│ 💰 <b>Balance</b> : <b>$${bal} USD</b>\n` +
              `└────────────────────────\n\n`;
          });
        }

        if (inactive.length > 0) {
          msg += `💤 <b>No Deposit History (${inactive.length}):</b>\n`;
          const inactiveLines = inactive.map(
            (r) => `• <b>${escapeTelegramHtml(r.store_name)}</b> (Bal: $${Number(r.balance || 0).toFixed(2)})`,
          );
          msg += inactiveLines.join('\n') + '\n';
        }
      }

      const keyboard = {
        inline_keyboard: [
          [{ text: '🔄 Refresh Report', callback_data: 'adm_dep_refresh' }],
        ],
      };

      if (callbackQueryId) {
        await this.answerCallbackQuery(callbackQueryId, '✓ Report Updated');
      }

      await this.sendDirectMessage(chatId, msg, keyboard);
    } catch (err: any) {
      this.logger.error(`Error in handleDepositTotalCommand: ${err.message}`);
      await this.sendDirectMessage(
        chatId,
        `❌ <b>Error:</b> Could not fetch deposit overview: ${escapeTelegramHtml(err.message)}`,
      );
    }
  }

  /**
   * Handles user text input when in an interactive state
   */
  private async handleInteractiveInput(chatId: string | number, from: any, text: string): Promise<boolean> {
    const state = await this.redisService.get<{ action: string; resellerId: string }>(
      `telegram:state:${chatId}`,
    );

    if (!state || state.action !== 'AWAITING_DEPOSIT') {
      return false;
    }

    const clean = text.replace(/[$ ]/g, '').trim();
    const num = parseFloat(clean);

    if (isNaN(num) || num <= 0) {
      await this.sendDirectMessage(
        chatId,
        '❌ Please enter a valid number (e.g. <code>5</code>, <code>10</code>, <code>50</code>) or send <b>/cancel</b> to abort.',
      );
      return true;
    }

    // Clear state
    await this.redisService.del(`telegram:state:${chatId}`);

    const reseller = await this.prisma.reseller.findUnique({
      where: { id: state.resellerId },
    });

    if (!reseller) {
      await this.sendDirectMessage(chatId, '❌ Reseller account not found.');
      return true;
    }

    await this.executeDeposit(chatId, reseller, num);
    return true;
  }

  /**
   * Handles inline keyboard button clicks
   */
  private async handleCallbackQuery(callbackQuery: any) {
    const data = callbackQuery.data;
    const chatId = callbackQuery.message?.chat?.id;
    const from = callbackQuery.from;

    if (!chatId || !data) return;

    // Acknowledge callback immediately
    await this.answerCallbackQuery(callbackQuery.id);

    if (data === 'show_games') {
      await this.handleListCommand(chatId, from, '');
    } else if (data.startsWith('list:')) {
      const gameCode = data.substring(5);
      await this.displayGamePrices(chatId, from, gameCode);
    } else if (data === 'cmd_account') {
      await this.handleAccountCommand(chatId, from);
    } else if (data === 'cmd_deposit') {
      await this.handleDepositCommand(chatId, from, '');
    } else if (data === 'dep_custom') {
      const reseller = await this.findReseller(from, chatId);
      if (reseller) {
        await this.redisService.set(
          `telegram:state:${chatId}`,
          { action: 'AWAITING_DEPOSIT', resellerId: reseller.id },
          300,
        );
        const promptMsg =
          `✏️ <b>Enter Custom Deposit Amount</b>\n\n` +
          `Store: <b>${escapeTelegramHtml(reseller.companyName)}</b>\n` +
          `Current Balance: <b>$${Number(reseller.balance || 0).toFixed(2)} USD</b>\n\n` +
          `Please reply with the exact amount in <b>USD</b> you wish to add.\n` +
          `<i>Examples:</i> <code>1</code>, <code>2.50</code>, <code>15</code>, <code>75.50</code>\n\n` +
          `<i>Type /cancel anytime to cancel.</i>`;
        await this.sendDirectMessage(chatId, promptMsg, {
          inline_keyboard: [[{ text: '❌ Cancel', callback_data: 'cancel' }]],
        });
      }
    } else if (data.startsWith('check_dep:')) {
      const tranId = data.substring(10);
      const reseller = await this.findReseller(from, chatId);
      if (reseller) {
        try {
          const status = await this.fundingService.checkDepositStatus(tranId, reseller.id);
          if (status.paid) {
            await this.sendDirectMessage(
              chatId,
              `✅ <b>Payment Confirmed!</b>\n\nYour balance of <b>$${Number(status.newBalance).toFixed(2)} USD</b> has been credited successfully!`,
            );
          } else {
            await this.sendDirectMessage(
              chatId,
              `⏳ <b>Awaiting Payment</b>\n\nPayment for <code>${tranId}</code> is not yet detected. Please scan the KHQR code or pay via ABA Mobile.`,
            );
          }
        } catch (err: any) {
          await this.sendDirectMessage(chatId, `⚠️ Payment check error: ${escapeTelegramHtml(err.message)}`);
        }
      }
    } else if (data.startsWith('dep_amt:')) {
      const amt = parseFloat(data.substring(8));
      const reseller = await this.findReseller(from, chatId);
      if (reseller && !isNaN(amt)) {
        await this.redisService.del(`telegram:state:${chatId}`);
        await this.executeDeposit(chatId, reseller, amt);
      }
    } else if (data === 'cancel') {
      await this.handleCancelCommand(chatId);
    } else if (data === 'adm_dep_refresh') {
      await this.handleDepositTotalCommand(chatId, from, '', callbackQuery.id);
    }
  }

  /**
   * Fallback response
   */
  private async handleFallbackHelp(chatId: string | number, from: any) {
    const reseller = await this.findReseller(from, chatId);

    if (reseller) {
      const helpMsg =
        `🌸 <b>SakuraAPI Bot</b>\n\n` +
        `Available commands:\n` +
        `• <b>/list</b> — View all games & package prices\n` +
        `• <b>/account</b> — Check balance and account info\n` +
        `• <b>/deposit</b> — Add balance via Bakong KHQR\n` +
        `• <b>/cancel</b> — Cancel current action\n` +
        `• <b>/help</b> — Show help menu`;

      await this.sendDirectMessage(chatId, helpMsg);
      return;
    }

    const helpMsg =
      `🌸 <b>SakuraAPI Bot</b>\n\n` +
      `Please send your 6-digit verification code in the format <code>VERIFY-XXXXXX</code> to link your account.\n\n` +
      `Generate your code from <b>Settings → Telegram Alerts</b> in your SakuraAPI dashboard.\n\n` +
      `You can also type <b>/list</b> to browse available games.`;

    await this.sendDirectMessage(chatId, helpMsg);
  }

  /**
   * Atomically verifies code, prevents duplicate linking, and links account
   */
  private async processVerification(rawCode: string, from: any, chat: any) {
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const telegramUserId = BigInt(from.id);
    const telegramChatId = BigInt(chat.id);
    const telegramUsername = from.username || from.first_name || 'User';

    const verification = await this.prisma.telegramVerification.findUnique({
      where: { codeHash },
      include: { reseller: true },
    });

    if (!verification) {
      const failMsg =
        `❌ <b>Verification Failed</b>\n\n` +
        `The code <code>${rawCode}</code> was not found.\n\n` +
        `Please check that you copied the code correctly from your SakuraAPI dashboard (<b>Settings → Telegram Alerts</b>).`;
      await this.sendDirectMessage(chat.id, failMsg);
      return;
    }

    if (verification.usedAt) {
      const failMsg =
        `❌ <b>Code Already Used</b>\n\n` +
        `This verification code has already been used.\n\n` +
        `Please generate a new code from your SakuraAPI dashboard (<b>Settings → Telegram Alerts</b>).`;
      await this.sendDirectMessage(chat.id, failMsg);
      return;
    }

    if (new Date() > verification.expiresAt) {
      const failMsg =
        `❌ <b>Code Expired</b>\n\n` +
        `This verification code has expired (valid for 5 minutes).\n\n` +
        `Please generate a new code from your SakuraAPI dashboard (<b>Settings → Telegram Alerts</b>).`;
      await this.sendDirectMessage(chat.id, failMsg);
      return;
    }

    const existingOther = await this.prisma.reseller.findFirst({
      where: {
        telegramId: telegramUserId,
        id: { not: verification.resellerId },
        telegramConnected: true,
      },
    });

    if (existingOther) {
      const conflictMsg =
        `⚠️ <b>Telegram Account Already Linked</b>\n\n` +
        `This Telegram account is already linked to another SakuraAPI reseller account.\n\n` +
        `To link this account here, please disconnect Telegram from your other SakuraAPI account first.`;
      await this.sendDirectMessage(chat.id, conflictMsg);
      return;
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const v = await tx.telegramVerification.findUnique({
          where: { id: verification.id },
        });
        if (!v || v.usedAt) {
          throw new Error('Code already consumed');
        }

        await tx.telegramVerification.update({
          where: { id: verification.id },
          data: { usedAt: new Date() },
        });

        await tx.reseller.update({
          where: { id: verification.resellerId },
          data: {
            telegramId: telegramUserId,
            telegramChatId: telegramChatId,
            telegramUsername: from.username || from.first_name || null,
            telegramConnected: true,
            telegramLinkedAt: new Date(),
          },
        });

        await tx.notificationPreferences.upsert({
          where: { resellerId: verification.resellerId },
          update: {},
          create: {
            resellerId: verification.resellerId,
            orders: true,
            balance: true,
            api: true,
            commission: true,
            system: true,
          },
        });
      });

      this.logger.log(`Successfully linked Telegram ID ${telegramUserId} to reseller ${verification.resellerId}`);

      const successMsg =
        `✅ <b>Success! Account Linked</b>\n\n` +
        `Your SakuraAPI account (<b>${escapeTelegramHtml(verification.reseller.companyName)}</b>) has been successfully linked to this Telegram chat!\n\n` +
        `👤 <b>Telegram User:</b> <code>@${telegramUsername}</code>\n` +
        `🆔 <b>Chat ID:</b> <code>${telegramChatId.toString()}</code>\n\n` +
        `<b>Available commands:</b>\n` +
        `• <b>/list</b> — View all games & package prices\n` +
        `• <b>/account</b> — Check balance and account details\n` +
        `• <b>/deposit</b> — Add balance via Bakong KHQR\n` +
        `• <b>/cancel</b> — Cancel current action`;

      const keyboard = {
        inline_keyboard: [
          [
            { text: '🎮 Browse Games', callback_data: 'show_games' },
            { text: '💰 View Balance', callback_data: 'cmd_account' },
          ],
          [
            { text: '💳 Deposit Funds', callback_data: 'cmd_deposit' },
          ],
        ],
      };

      await this.sendDirectMessage(chat.id, successMsg, keyboard);
    } catch (err: any) {
      this.logger.error(`Transaction failed during Telegram verification: ${err.message}`);
      const errReply =
        `❌ <b>Verification Processing Error</b>\n\n` +
        `Could not complete account linking. Please generate a fresh code and try again.`;
      await this.sendDirectMessage(chat.id, errReply);
    }
  }

  /**
   * Helper to send an immediate direct message with optional reply_markup
   */
  async sendDirectMessage(chatId: string | number, text: string, replyMarkup?: any): Promise<boolean> {
    if (!this.botToken) {
      this.logger.warn('TELEGRAM_BOT_TOKEN not configured; skipping direct message');
      return false;
    }

    try {
      const payload: Record<string, any> = {
        chat_id: String(chatId),
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      };

      if (replyMarkup) {
        payload.reply_markup = replyMarkup;
      }

      const res = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({ ok: false }));
      return res.ok && data.ok;
    } catch (err: any) {
      this.logger.error(`Failed to send direct Telegram message: ${err.message}`);
      return false;
    }
  }

  /**
   * Generates a high-resolution KHQR Card placed inside the custom SakuraAPI frame with:
   * 1. SakuraAPI custom purple theme frame with sakura flowers & logo
   * 2. Store name & deposit amount in clean purple/indigo typography
   * 3. QR code with official circular Bakong logo badge centered
   * 4. Error correction level 'H' ensuring 100% scan reliability
   */
  private async generateKhqrWithBakongBadge(
    qrString: string,
    storeName = 'Sakura Reseller',
    amountStr = '',
  ): Promise<Buffer> {
    const frameWidth = 819;
    const frameHeight = 1024;
    const qrSize = 480;

    // 1. Generate base QR code with High error correction
    const qrBuffer = await QRCode.toBuffer(qrString, {
      type: 'png',
      width: qrSize,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });

    // 2. Bakong center logo diameter: ~22% of QR size (~105px)
    const logoSize = Math.round(qrSize * 0.22);
    const badgeBuffer = Buffer.from(BAKONG_CIRCULAR_BADGE_BASE64, 'base64');

    const resizedBadge = await sharp(badgeBuffer)
      .resize(logoSize, logoSize)
      .toBuffer();

    const centerPos = Math.round((qrSize - logoSize) / 2);

    // 3. Composite circular badge directly into center of QR
    const qrWithLogoBuffer = await sharp(qrBuffer)
      .composite([
        {
          input: resizedBadge,
          top: centerPos,
          left: centerPos,
        },
      ])
      .png()
      .toBuffer();

    // 4. Create typography overlay SVG for store name, amount, and footer
    const safeStoreName = (storeName || 'Sakura Reseller')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&#34;')
      .replace(/'/g, '&#39;');

    const safeAmount = (amountStr || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&#34;')
      .replace(/'/g, '&#39;');

    const overlaySvg = `
      <svg width="${frameWidth}" height="${frameHeight}" xmlns="http://www.w3.org/2000/svg">
        <text x="414" y="258" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="24" font-weight="800" fill="#6D28D9" text-anchor="middle" letter-spacing="1">${safeStoreName.toUpperCase()}</text>
        <text x="414" y="304" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="36" font-weight="900" fill="#1E1B4B" text-anchor="middle">${safeAmount}</text>
        <line x1="160" y1="324" x2="668" y2="324" stroke="#DDD6FE" stroke-width="1.5" stroke-dasharray="6 4" />
        <text x="414" y="860" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="16" font-weight="700" fill="#7C3AED" text-anchor="middle">Scan with any Banking App (KHQR)</text>
        <text x="414" y="885" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="13" font-weight="600" fill="#A78BFA" text-anchor="middle">ABA • Bakong • ACLEDA • Wing</text>
      </svg>
    `;

    const topPos = 345;
    const leftPos = Math.round((frameWidth - qrSize) / 2); // 170

    // 5. Composite onto the custom SakuraAPI frame
    return sharp(SAKURA_FRAME_BUFFER)
      .composite([
        { input: Buffer.from(overlaySvg), top: 0, left: 0 },
        { input: qrWithLogoBuffer, top: topPos, left: leftPos },
      ])
      .jpeg({ quality: 95 })
      .toBuffer();
  }

  /**
   * Helper to send an in-memory image buffer as a direct photo
   */
  async sendPhotoBuffer(
    chatId: string | number,
    buffer: Buffer,
    caption: string,
    replyMarkup?: any,
  ): Promise<boolean> {
    if (!this.botToken) return false;

    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('photo', new Blob([new Uint8Array(buffer)], { type: 'image/png' }), 'khqr.png');
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      if (replyMarkup) {
        form.append(
          'reply_markup',
          typeof replyMarkup === 'string' ? replyMarkup : JSON.stringify(replyMarkup),
        );
      }

      const res = await fetch(`https://api.telegram.org/bot${this.botToken}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (res.ok && data.ok) return true;
      this.logger.warn(`sendPhotoBuffer failed: ${JSON.stringify(data)}`);
      return false;
    } catch (err: any) {
      this.logger.warn(`Failed sending photo buffer: ${err.message}`);
      return false;
    }
  }

  /**
   * Helper to send a direct photo with caption and optional reply_markup
   */
  async sendDirectPhoto(chatId: string | number, photoUrl: string, caption: string, replyMarkup?: any): Promise<boolean> {
    if (!this.botToken) return false;

    try {
      // 1. Try downloading photo bytes and uploading via FormData (multipart)
      try {
        const resImg = await fetch(photoUrl, { signal: AbortSignal.timeout(6000) });
        if (resImg.ok) {
          const arrayBuffer = await resImg.arrayBuffer();
          const form = new FormData();
          form.append('chat_id', String(chatId));
          form.append('photo', new Blob([arrayBuffer], { type: 'image/png' }), 'khqr.png');
          form.append('caption', caption);
          form.append('parse_mode', 'HTML');
          if (replyMarkup) {
            form.append(
              'reply_markup',
              typeof replyMarkup === 'string' ? replyMarkup : JSON.stringify(replyMarkup),
            );
          }

          const res = await fetch(`https://api.telegram.org/bot${this.botToken}/sendPhoto`, {
            method: 'POST',
            body: form,
          });
          const data = await res.json().catch(() => ({ ok: false }));
          if (res.ok && data.ok) return true;
          this.logger.warn(`Telegram sendPhoto via FormData failed: ${JSON.stringify(data)}`);
        }
      } catch (uploadErr: any) {
        this.logger.warn(`Failed fetching photo bytes for FormData: ${uploadErr.message}`);
      }

      // 2. Fallback to sending photo URL via JSON
      const payload: Record<string, any> = {
        chat_id: String(chatId),
        photo: photoUrl,
        caption,
        parse_mode: 'HTML',
      };

      if (replyMarkup) {
        payload.reply_markup = replyMarkup;
      }

      const res = await fetch(`https://api.telegram.org/bot${this.botToken}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (res.ok && data.ok) return true;
      this.logger.warn(`Telegram sendPhoto via JSON failed: ${JSON.stringify(data)}`);
      return false;
    } catch (err: any) {
      this.logger.warn(`Failed to send direct Telegram photo: ${err.message}`);
      return false;
    }
  }

  /**
   * Helper to acknowledge a callback query
   */
  async answerCallbackQuery(callbackQueryId: string, text?: string): Promise<boolean> {
    if (!this.botToken) return false;

    try {
      await fetch(`https://api.telegram.org/bot${this.botToken}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: callbackQueryId,
          text: text || undefined,
        }),
      });
      return true;
    } catch {
      return false;
    }
  }
}

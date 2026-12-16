import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function escapeTelegramHtml(text: string | number | null | undefined): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class AdminAlertService {
  private readonly logger = new Logger(AdminAlertService.name);
  private readonly DEFAULT_ADMIN_TG_ID = '7301310227';

  constructor(private readonly configService: ConfigService) {}

  getAdminChatId(): string {
    const configured =
      this.configService.get<string>('TELEGRAM_ADMIN_CHAT_ID') ||
      process.env.TELEGRAM_ADMIN_CHAT_ID;
    return (configured || this.DEFAULT_ADMIN_TG_ID).replace(/^["']|["']$/g, '').trim();
  }

  private getBotToken(): string {
    const token =
      this.configService.get<string>('TELEGRAM_BOT_TOKEN') ||
      process.env.TELEGRAM_BOT_TOKEN ||
      '8741230431:AAG-XybYzQvqT4YVYdQx8V8U_afE43Kippw';
    return token.replace(/^["']|["']$/g, '').trim();
  }

  /**
   * Format date & time in Cambodia / Indochina timezone (UTC+7)
   */
  formatCambodiaTime(date = new Date()): string {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  /**
   * Sends an immediate direct HTML message to any Telegram chat
   */
  async sendMessage(chatId: string | number, text: string, replyMarkup?: any): Promise<boolean> {
    const botToken = this.getBotToken();

    if (!botToken || !chatId) {
      this.logger.warn('Telegram bot token or chat ID missing; cannot send message');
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

      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data.ok) {
        this.logger.warn(`Failed to send Telegram message to ${chatId}: ${JSON.stringify(data)}`);
        return false;
      }
      return true;
    } catch (err: any) {
      this.logger.error(`Error sending Telegram message to ${chatId}: ${err.message}`);
      return false;
    }
  }

  /**
   * Sends an immediate direct HTML alert to the admin's Telegram chat
   */
  async sendAdminAlert(text: string, replyMarkup?: any): Promise<boolean> {
    const adminChatId = this.getAdminChatId();
    return this.sendMessage(adminChatId, text, replyMarkup);
  }

  /**
   * Notify reseller in Telegram upon deposit approval
   */
  async notifyResellerDepositSuccess(
    chatId: string | number,
    params: {
      companyName: string;
      amount: number | string;
      newBalance: number | string;
      transactionNumber: string;
    },
  ): Promise<boolean> {
    const amt = Number(params.amount).toFixed(2);
    const newBal = Number(params.newBalance).toFixed(2);
    const timeStr = this.formatCambodiaTime();

    const msg =
      `✅ <b>DEPOSIT SUCCESSFUL!</b>\n` +
      `┌────────────────────────\n` +
      `│ 🏢 <b>Store</b>       : <b>${escapeTelegramHtml(params.companyName)}</b>\n` +
      `│ 💵 <b>Amount</b>      : <b>+$${amt} USD</b>\n` +
      `│ 💰 <b>New Balance</b> : <b>$${newBal} USD</b>\n` +
      `│ 🆔 <b>Tran ID</b>     : <code>${params.transactionNumber}</code>\n` +
      `│ ⏰ <b>Time</b>        : ${timeStr}\n` +
      `└────────────────────────\n` +
      `⚡ <i>Your funds are now available in your balance!</i>`;

    const keyboard = {
      inline_keyboard: [
        [
          { text: '💰 View Balance', callback_data: 'cmd_account' },
          { text: '🎮 Browse Games', callback_data: 'show_games' },
        ],
      ],
    };

    return this.sendMessage(chatId, msg, keyboard);
  }

  /**
   * Alert Admin when a new reseller registers
   */
  async notifyNewReseller(params: {
    name: string;
    email: string;
    telegram?: string | null;
    companyName?: string | null;
    resellerId: string;
    method: string;
  }): Promise<void> {
    const timeStr = this.formatCambodiaTime();
    const storeName = params.companyName || `${params.name}'s Store`;
    const tgHandle = params.telegram
      ? params.telegram.startsWith('@')
        ? params.telegram
        : `@${params.telegram}`
      : '<i>None</i>';

    const message =
      `🎉 <b>[ALERT] គណនី Reseller ថ្មីបានចុះឈ្មោះ!</b>\n` +
      `┌────────────────────────\n` +
      `│ 🏢 <b>ហាង :</b> <b>${escapeTelegramHtml(storeName)}</b>\n` +
      `│ 👤 <b>ឈ្មោះ :</b> ${escapeTelegramHtml(params.name)}\n` +
      `│ 📧 <b>Email:</b> <code>${escapeTelegramHtml(params.email)}</code>\n` +
      `│ 📱 <b>Telegram:</b> ${escapeTelegramHtml(tgHandle)}\n` +
      `│ 🔐 <b>វិធីសាស្ត្រ:</b> ${escapeTelegramHtml(params.method)}\n` +
      `│ 💵 <b>Balance :</b> $0.00 USD\n` +
      `├────────────────────────\n` +
      `│ 🆔 <b>ID   :</b> <code>${params.resellerId}</code>\n` +
      `│ ⏰ <b>ពេល  :</b> ${timeStr}\n` +
      `└────────────────────────`;

    await this.sendAdminAlert(message);
  }

  /**
   * Alert Admin when a reseller logs in
   */
  async notifyResellerLogin(params: {
    name: string;
    email: string;
    companyName?: string | null;
    resellerId?: string | null;
    balance?: number | string | null;
    method: string;
    ip?: string;
    userAgent?: string;
  }): Promise<void> {
    const timeStr = this.formatCambodiaTime();
    const storeName = params.companyName || `${params.name}'s Store`;
    const bal = params.balance !== undefined && params.balance !== null
      ? `$${Number(params.balance).toFixed(2)} USD`
      : 'N/A';

    // Simplify user agent
    let device = 'Browser / Device';
    if (params.userAgent) {
      if (params.userAgent.includes('Mobile') || params.userAgent.includes('Android') || params.userAgent.includes('iPhone')) {
        device = 'Mobile Device';
      } else if (params.userAgent.includes('Windows')) {
        device = 'Windows PC';
      } else if (params.userAgent.includes('Macintosh')) {
        device = 'Mac OS';
      }
    }

    const message =
      `🔐 <b>[ALERT] Reseller បានចូលប្រើប្រាស់ (Login)!</b>\n` +
      `┌────────────────────────\n` +
      `│ 🏢 <b>ហាង :</b> <b>${escapeTelegramHtml(storeName)}</b>\n` +
      `│ 👤 <b>ឈ្មោះ :</b> ${escapeTelegramHtml(params.name)}\n` +
      `│ 📧 <b>Email:</b> <code>${escapeTelegramHtml(params.email)}</code>\n` +
      `│ 💰 <b>Balance :</b> <b>${bal}</b>\n` +
      `│ 🔑 <b>វិធីសាស្ត្រ:</b> ${escapeTelegramHtml(params.method)}\n` +
      `├────────────────────────\n` +
      `│ 🌐 <b>IP   :</b> <code>${escapeTelegramHtml(params.ip || '127.0.0.1')}</code>\n` +
      `│ 🖥️ <b>ឧបករណ៍:</b> <i>${escapeTelegramHtml(device)}</i>\n` +
      `│ ⏰ <b>ពេល  :</b> ${timeStr}\n` +
      `└────────────────────────`;

    await this.sendAdminAlert(message);
  }

  /**
   * Alert Admin when a reseller deposits balance (Bakong KHQR)
   */
  async notifyResellerDeposit(params: {
    resellerId: string;
    companyName: string;
    email?: string;
    amount: number | string;
    newBalance: number | string;
    previousBalance?: number | string;
    transactionNumber: string;
  }): Promise<void> {
    const timeStr = this.formatCambodiaTime();
    const amt = Number(params.amount).toFixed(2);
    const newBal = Number(params.newBalance).toFixed(2);
    const prevBal = params.previousBalance !== undefined
      ? `$${Number(params.previousBalance).toFixed(2)} → `
      : '';

    const message =
      `💳 <b>[ALERT] Reseller បានបញ្ចូលលុយ (Deposit)!</b>\n` +
      `┌────────────────────────\n` +
      `│ 🏢 <b>ហាង :</b> <b>${escapeTelegramHtml(params.companyName)}</b>\n` +
      (params.email ? `│ 📧 <b>Email:</b> <code>${escapeTelegramHtml(params.email)}</code>\n` : '') +
      `│ 💵 <b>ចំនួនទឹកប្រាក់:</b> <b>+$${amt} USD</b>\n` +
      `│ 💰 <b>សមតុល្យ :</b> ${prevBal}<b>$${newBal} USD</b>\n` +
      `├────────────────────────\n` +
      `│ 🆔 <b>Tran ID:</b> <code>${params.transactionNumber}</code>\n` +
      `│ 🏦 <b>វិធីសាស្ត្រ:</b> Bakong KHQR (Auto Credited)\n` +
      `│ ⏰ <b>ពេល   :</b> ${timeStr}\n` +
      `└────────────────────────`;

    await this.sendAdminAlert(message);
  }
}

export function escapeTelegramHtml(text: string | number | null | undefined): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getHeaderGameName(rawName?: string): string {
  const name = (rawName || 'GAME').toUpperCase().trim();
  if (name.includes('FREE FIRE')) return 'FREE FIRE';
  if (name.includes('MOBILE LEGENDS') || name.includes('MLBB')) return 'MOBILE LEGENDS';
  if (name.includes('PUBG')) return 'PUBG MOBILE';
  if (name.includes('HONOR OF KINGS') || name.includes('HOK')) return 'HONOR OF KINGS';
  if (name.includes('ARENA OF VALOR') || name.includes('ROV')) return 'ARENA OF VALOR';
  if (name.includes('GENSHIN')) return 'GENSHIN IMPACT';
  if (name.includes('VALORANT')) return 'VALORANT';
  if (name.includes('ROBLOX')) return 'ROBLOX';
  return name.replace(/^GARENA\s+/i, '');
}

export function formatTimeOnly(dateInput?: Date | string | null): string {
  if (!dateInput) {
    const d = new Date();
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatFullDateTime(dateInput?: Date | string | null): string {
  if (!dateInput) {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const time = d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    return `${yyyy}-${mm}-${dd} ${time}`;
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return `${yyyy}-${mm}-${dd} ${time}`;
}

export interface OrderTemplateParams {
  orderNumber: string;
  gameName?: string;
  productName?: string;
  playerId?: string;
  serverZone?: string;
  amount: number | string;
  status: string;
  reason?: string;
  playerName?: string;
  resellerName?: string;
  voucherCode?: string;
  previousBalance?: number | string;
  newBalance?: number | string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export function formatOrderNotification(
  type: 'CREATED' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUNDED',
  params: OrderTemplateParams,
): { title: string; message: string } {
  const headerGame = getHeaderGameName(params.gameName);
  const safeProduct = escapeTelegramHtml(params.productName || 'Top-up Package');
  const safePlayer = escapeTelegramHtml(params.playerId || 'N/A');
  const safeZone = params.serverZone ? ` (${escapeTelegramHtml(params.serverZone)})` : '';
  const safeAmount = Number(params.amount).toFixed(2);
  const safePlayerName = escapeTelegramHtml(params.playerName || '-');
  const safeResellerName = escapeTelegramHtml(params.resellerName || 'Reseller');
  const safeCode = params.voucherCode ? escapeTelegramHtml(params.voucherCode) : '';

  const prevBal =
    params.previousBalance !== undefined && params.previousBalance !== null
      ? Number(params.previousBalance).toFixed(2)
      : '0.00';
  const newBal =
    params.newBalance !== undefined && params.newBalance !== null
      ? Number(params.newBalance).toFixed(2)
      : '0.00';

  switch (type) {
    case 'SUCCESS': {
      const timeStart = formatTimeOnly(params.createdAt);
      const timeEnd = formatTimeOnly(params.updatedAt || new Date());
      const timeStr = `${timeStart} → ${timeEnd}`;
      const codeRow = safeCode
        ? `├────────────────────────\n│ Code     : <code>${safeCode}</code>\n`
        : '';

      return {
        title: `${headerGame} · SUCCESS (#${params.orderNumber})`,
        message:
          `<blockquote><b>✅ ${headerGame} · SUCCESS</b>\n` +
          `┌────────────────────────\n` +
          `│ Product  : ${safeProduct}\n` +
          `│ Price    : $${safeAmount}\n` +
          `│ Player ID: ${safePlayer}${safeZone}\n` +
          `│ Name     : ${safePlayerName}\n` +
          `├────────────────────────\n` +
          `│ Reseller : ${safeResellerName}\n` +
          `├────────────────────────\n` +
          `│ Balance  : $${prevBal} → $${newBal}\n` +
          `│ Time     : ${timeStr}\n` +
          codeRow +
          `├────────────────────────\n` +
          `│ Status   : Delivered ✅\n` +
          `└────────────────────────</blockquote>`,
      };
    }

    case 'FAILED':
    case 'REFUNDED': {
      const safeReason = escapeTelegramHtml(params.reason || 'Provider top-up rejected');
      const createdAtStr = formatFullDateTime(params.createdAt);
      const updatedAtStr = formatFullDateTime(params.updatedAt || new Date());

      return {
        title: `${headerGame} · REFUNDED (#${params.orderNumber})`,
        message:
          `<blockquote><b>❌ ${headerGame} · REFUNDED</b>\n` +
          `┌────────────────────────\n` +
          `│ Product    : ${safeProduct}\n` +
          `│ Price      : $${safeAmount}\n` +
          `│ Player ID  : ${safePlayer}${safeZone}\n` +
          `│ Name       : ${safePlayerName}\n` +
          `├────────────────────────\n` +
          `│ Balance    : $${prevBal} → $${newBal}\n` +
          `│ Reason     : ${safeReason}\n` +
          `├────────────────────────\n` +
          `│ Created At : ${createdAtStr}\n` +
          `│ Updated At : ${updatedAtStr}\n` +
          `├────────────────────────\n` +
          `│ Status     : REFUNDED ❌\n` +
          `└────────────────────────</blockquote>`,
      };
    }

    case 'PROCESSING':
    case 'CREATED':
    default: {
      const timeStr = `${formatTimeOnly(params.createdAt)} → In Progress`;

      return {
        title: `${headerGame} · PROCESSING (#${params.orderNumber})`,
        message:
          `<blockquote><b>⏳ ${headerGame} · PROCESSING</b>\n` +
          `┌────────────────────────\n` +
          `│ Product  : ${safeProduct}\n` +
          `│ Price    : $${safeAmount}\n` +
          `│ Player ID: ${safePlayer}${safeZone}\n` +
          `│ Name     : ${safePlayerName}\n` +
          `├────────────────────────\n` +
          `│ Reseller : ${safeResellerName}\n` +
          `├────────────────────────\n` +
          `│ Balance  : $${prevBal} → $${newBal}\n` +
          `│ Time     : ${timeStr}\n` +
          `├────────────────────────\n` +
          `│ Status   : PROCESSING\n` +
          `└────────────────────────</blockquote>`,
      };
    }
  }
}

export interface BalanceTemplateParams {
  type: 'TOPUP' | 'DEDUCT' | 'REFUND' | 'ADJUST';
  previousBalance: number | string;
  amount: number | string;
  newBalance: number | string;
  note?: string;
  transactionNumber?: string;
}

export function formatBalanceNotification(params: BalanceTemplateParams): { title: string; message: string } {
  const safePrev = Number(params.previousBalance).toFixed(2);
  const safeAmount = Number(params.amount).toFixed(2);
  const safeNew = Number(params.newBalance).toFixed(2);
  const safeNote = params.note ? escapeTelegramHtml(params.note) : '';
  const sign = Number(params.amount) >= 0 ? '+' : '';

  let header = '💳 <b>Balance Updated</b>';
  if (params.type === 'TOPUP') header = '💰 <b>Balance Top-up Received</b>';
  else if (params.type === 'REFUND') header = '🔄 <b>Balance Refund Credited</b>';
  else if (params.type === 'DEDUCT') header = '💸 <b>Balance Deducted</b>';

  let msg =
    `${header}\n\n` +
    `<b>Previous Balance:</b> $${safePrev} USD\n` +
    `<b>Change:</b> ${sign}$${safeAmount} USD\n` +
    `<b>New Balance:</b> <b>$${safeNew} USD</b>`;

  if (params.transactionNumber) {
    msg += `\n<b>Tx Number:</b> <code>${escapeTelegramHtml(params.transactionNumber)}</code>`;
  }
  if (safeNote) {
    msg += `\n<b>Note:</b> ${safeNote}`;
  }

  return {
    title: `Balance Change: ${sign}$${safeAmount} USD`,
    message: msg,
  };
}

export function formatApiKeyNotification(action: 'CREATED' | 'REVOKED', keyName: string, prefix?: string): { title: string; message: string } {
  const safeName = escapeTelegramHtml(keyName);
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19) + ' UTC';

  if (action === 'CREATED') {
    return {
      title: `API Key Created: ${keyName}`,
      message:
        `🔑 <b>API Key Created</b>\n\n` +
        `<b>Key Name:</b> ${safeName}\n` +
        (prefix ? `<b>Prefix:</b> <code>${escapeTelegramHtml(prefix)}...</code>\n` : '') +
        `<b>Created At:</b> ${now}\n` +
        `<i>Keep your API keys confidential and never share secret keys publicly.</i>`,
    };
  } else {
    return {
      title: `API Key Revoked: ${keyName}`,
      message:
        `⚠️ <b>API Key Revoked</b>\n\n` +
        `<b>Key Name:</b> ${safeName}\n` +
        `<b>Revoked At:</b> ${now}\n` +
        `<i>Any requests using this key will now be rejected.</i>`,
    };
  }
}

export function formatSystemNotification(title: string, message: string): { title: string; message: string } {
  return {
    title,
    message: `📢 <b>${escapeTelegramHtml(title)}</b>\n\n${escapeTelegramHtml(message)}`,
  };
}

export function formatCommissionNotification(orderNumber: string, commission: number | string): { title: string; message: string } {
  const safeOrder = escapeTelegramHtml(orderNumber);
  const safeComm = Number(commission).toFixed(2);
  return {
    title: `Commission Earned: +$${safeComm}`,
    message:
      `💰 <b>Commission Earned</b>\n\n` +
      `<b>Order ID:</b> <code>#${safeOrder}</code>\n` +
      `<b>Commission:</b> +$${safeComm} USD\n` +
      `<b>Status:</b> ✅ Credited to balance`,
  };
}

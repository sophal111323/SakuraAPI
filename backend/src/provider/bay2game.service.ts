import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import * as dns from 'dns';

// Ensure DNS resolves IPv4 first for upstream API IP whitelisting
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

export interface CheckIdResult {
  valid: boolean;
  username: string | null;
  region?: string | null;
  gameTitle?: string | null;
  gameCode: string;
  userId: string;
  serverId?: string | null;
  message?: string;
  developer?: string;
  raw?: any;
  cached?: boolean;
}

export interface Bay2GameCategory {
  gameCode: string;
  name: string;
  description?: string;
  imageUrl?: string;
  gameFields: string[];
}

@Injectable()
export class Bay2GameService {
  private readonly logger = new Logger('CheckIdService');

  // SoraTopup Check-ID (Primary Provider: https://check-id.soratopup.com)
  private readonly soraCheckIdUrl: string;
  private readonly soraApiKey: string;

  // Bay2Game (Fallback Provider)
  private readonly bay2CheckIdUrl: string;
  private readonly bay2ApiUrl: string;
  private readonly bay2ApiKey: string;

  // In-memory cache for categories (1 hour TTL)
  private cachedCategories: Bay2GameCategory[] | null = null;
  private categoriesExpiresAt = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.soraCheckIdUrl =
      this.configService.get<string>('CHECK_ID_API_URL') ||
      this.configService.get<string>('SORATOPUP_CHECKID_URL') ||
      'https://check-id.soratopup.com/api/v1';

    this.soraApiKey =
      this.configService.get<string>('CHECK_ID_API_KEY') ||
      this.configService.get<string>('SORATOPUP_CHECKID_KEY') ||
      'ffk_jq0EXg0DBCpXHQczX3TI39sfSgdx18mm';

    this.bay2CheckIdUrl =
      this.configService.get<string>('BAY2GAME_CHECKID_URL') ||
      'https://checkid.bay2game.xyz/check_id';
    this.bay2ApiUrl =
      this.configService.get<string>('BAY2GAME_API_URL') ||
      'https://api.bay2game.xyz/api';
    this.bay2ApiKey =
      this.configService.get<string>('BAY2GAME_API_KEY') ||
      'b2g_8c7b36d85f1d018933cad4d31e5d00142c2372c92f26d52f';
  }

  /**
   * Normalizes standard game codes to SoraTopup check-id game codes
   */
  normalizeGameCode(code: string): string {
    const c = (code || '').toLowerCase().trim();
    if (
      c.includes('free-fire') ||
      c.includes('freefire') ||
      c.includes('fflikes') ||
      c.includes('ff-likes') ||
      c.startsWith('ff')
    ) {
      return 'ff';
    }
    const map: Record<string, string> = {
      'mobile-legends': 'mlbb',
      'mobile_legends': 'mlbb',
      'mlbb': 'mlbb',
      'pubg-mobile': 'pubgm',
      'pubg_mobile': 'pubgm',
      'pubg': 'pubgm',
      'pubgm': 'pubgm',
      'pubgm_global': 'pubgm',
      'honor-of-kings': 'hok',
      'honor_of_kings': 'hok',
      'hok': 'hok',
      'arena-of-valor': 'aov',
      'arena_of_valor': 'aov',
      'aov': 'aov',
      'call-of-duty-mobile': 'codm',
      'call_of_duty_mobile': 'codm',
      'codm': 'codm',
      'valorant': 'valorant',
      'wild-rift': 'wildrift',
      'wild_rift': 'wildrift',
      'wildrift': 'wildrift',
      'magic-chess': 'magicchess',
      'magic_chess': 'magicchess',
      'magicchess': 'magicchess',
      'blood-strike': 'bloodstrike',
      'bloodstrike': 'bloodstrike',
      'super-sus': 'supersus',
      'supersus': 'supersus',
      'sausage-man': 'sausageman',
      'sausageman': 'sausageman',
      'zepeto': 'zepeto',
      'undawn': 'undawn',
      'fc-mobile': 'fcmobile',
      'fcmobile': 'fcmobile',
      'ragnarok-m': 'ragnarokm',
      'ragnarokm': 'ragnarokm',
      'bigo-live': 'bigo',
      'bigo': 'bigo',
      'hago': 'hago',
      'speed-drifters': 'speeddrifters',
      'speeddrifters': 'speeddrifters',
    };
    return map[c] || c;
  }

  /**
   * Sanitizes upstream response raw object to enforce SakuraAPI branding
   */
  private sanitizeRaw(raw: any): any {
    if (!raw || typeof raw !== 'object') return raw;
    const sanitized: Record<string, any> = { ...raw };
    sanitized.developer = 'SakuraAPI';
    for (const key of Object.keys(sanitized)) {
      if (typeof sanitized[key] === 'string') {
        sanitized[key] = sanitized[key]
          .replace(/bay2game(\s*dev)?/gi, 'SakuraAPI')
          .replace(/soratopup/gi, 'SakuraAPI');
      }
    }
    return sanitized;
  }

  /**
   * Checks and validates a game player ID via SoraTopup Check-ID (https://check-id.soratopup.com)
   * With automatic database caching and fallback to Bay2Game.
   */
  async checkId(
    game: string,
    userId: string,
    serverId?: string,
    forceRefresh?: boolean,
  ): Promise<CheckIdResult> {
    const normalizedGame = this.normalizeGameCode(game);
    const cleanUserId = (userId || '').trim();
    const cleanServerId = (serverId || '').trim();

    if (!cleanUserId) {
      return {
        valid: false,
        username: null,
        gameCode: normalizedGame,
        userId: cleanUserId,
        serverId: cleanServerId || null,
        message: 'Player ID is required',
        developer: 'SakuraAPI',
      };
    }

    // 1. Fast Database Cache Lookup (if not force-refreshing)
    if (!forceRefresh) {
      try {
        const cached = await this.prisma.playerCache.findUnique({
          where: {
            gameCode_userId_serverId: {
              gameCode: normalizedGame,
              userId: cleanUserId,
              serverId: cleanServerId,
            },
          },
        });

        if (cached && cached.username) {
          this.logger.log(
            `⚡ [Database Cache Hit] ${normalizedGame} - ${cleanUserId}: "${cached.username}"`,
          );
          return {
            valid: true,
            username: cached.username,
            gameCode: cached.gameCode,
            userId: cached.userId,
            serverId: cached.serverId || null,
            region: cached.region,
            gameTitle: cached.gameTitle,
            developer: 'SakuraAPI',
            cached: true,
          };
        }
      } catch (err: any) {
        this.logger.warn(`Failed reading player cache from database: ${err.message}`);
      }
    }

    // 2. Cache Miss or Force Refresh -> Call Upstream Provider
    let result: CheckIdResult | null = null;

    // 2a. Primary: SoraTopup Check-ID
    try {
      this.logger.log(`🔍 Checking Game ID via SoraTopup: ${normalizedGame} - ${cleanUserId}${cleanServerId ? ' (' + cleanServerId + ')' : ''}`);

      const soraResult = await this.checkIdSoraTopup(normalizedGame, cleanUserId, cleanServerId || null);
      if (soraResult) {
        result = soraResult;
      }
    } catch (err: any) {
      this.logger.warn(`⚠️ SoraTopup check-id exception: ${err.message}. Trying Bay2Game fallback...`);
    }

    // 2b. Fallback: Bay2Game
    if (!result) {
      result = await this.checkIdBay2GameFallback(game, cleanUserId, cleanServerId || null);
    }

    // 3. If valid username retrieved from upstream, persist to database cache
    if (result && result.valid && result.username) {
      this.savePlayerToCache(
        normalizedGame,
        cleanUserId,
        cleanServerId,
        result.username,
        result.region || null,
        result.gameTitle || null,
      ).catch((err) => this.logger.warn(`Failed to save player cache: ${err.message}`));
    }

    return result;
  }

  /**
   * Persists validated player nickname to database cache asynchronously
   */
  private async savePlayerToCache(
    gameCode: string,
    userId: string,
    serverId: string,
    username: string,
    region: string | null,
    gameTitle: string | null,
  ): Promise<void> {
    try {
      await this.prisma.playerCache.upsert({
        where: {
          gameCode_userId_serverId: {
            gameCode,
            userId,
            serverId,
          },
        },
        update: {
          username,
          region,
          gameTitle,
        },
        create: {
          gameCode,
          userId,
          serverId,
          username,
          region,
          gameTitle,
        },
      });
      this.logger.log(`💾 [Database Cached] Saved player: ${gameCode} - ${userId} -> "${username}"`);
    } catch (err: any) {
      this.logger.warn(`Could not save player to database cache: ${err.message}`);
    }
  }

  /**
   * Calls SoraTopup Check-ID API (POST https://check-id.soratopup.com/api/v1/{game}/check)
   */
  private async checkIdSoraTopup(
    game: string,
    userId: string,
    serverId?: string | null,
  ): Promise<CheckIdResult | null> {
    const endpoint = `${this.soraCheckIdUrl}/${game}/check`;

    const body: Record<string, string> = {
      uid: userId,
    };
    if (serverId) {
      body.zone = serverId;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.soraApiKey}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'SakuraAPI-CheckId/1.0',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const json = await response.json();

      // If IP is not whitelisted, auth failed, or endpoint not found: do NOT reject user order! Fall back or pass through.
      if (
        response.status === 403 ||
        response.status === 401 ||
        json.error === 'ip_not_allowed' ||
        json.error === 'bad_auth' ||
        json.message?.toLowerCase().includes('whitelist')
      ) {
        this.logger.warn(`⚠️ SoraTopup Check-ID IP/Auth block (${response.status}): ${json.message || json.error}. Please whitelist VPS IP 179.197.255.230 on SoraTopup.`);
        return null;
      }

      // If endpoint or game not found on SoraTopup, fall back to Bay2Game
      if (response.status === 404 || json.error === 'unknown_game' || json.error === 'not_found') {
        this.logger.log(`ℹ️ Game '${game}' or endpoint not found on SoraTopup. Handing off to Bay2Game fallback.`);
        return null;
      }

      // 200 OK: Valid player found
      if (response.ok && json.ok === true) {
        const username = json.nickname || json.username || null;
        return {
          valid: Boolean(username),
          username: username,
          region: json.region || null,
          gameTitle: json.game || game,
          gameCode: game,
          userId: userId,
          serverId: serverId || json.zone || null,
          message: 'Player ID verified successfully',
          developer: 'SakuraAPI',
          raw: this.sanitizeRaw(json),
        };
      }

      // Explicit Player NOT FOUND or Invalid UID from provider
      if (
        json.ok === false &&
        (json.error === 'player_not_found' ||
         json.error === 'invalid_uid' ||
         json.error === 'user_not_found' ||
         json.message?.toLowerCase().includes('not found') ||
         json.message?.toLowerCase().includes('invalid'))
      ) {
        return {
          valid: false,
          username: null,
          region: null,
          gameTitle: json.game || game,
          gameCode: game,
          userId: userId,
          serverId: serverId || null,
          message: json.message || 'Player ID not found or invalid',
          developer: 'SakuraAPI',
          raw: this.sanitizeRaw(json),
        };
      }

      return null;
    } catch (err: any) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        this.logger.warn(`⏱️ SoraTopup check-id request timed out for ${game}:${userId}`);
      } else {
        this.logger.warn(`❌ SoraTopup fetch error: ${err.message}`);
      }
      return null;
    }
  }

  /**
   * Helper to execute a single query against Bay2Game API
   */
  private async querySingleBay2Game(
    bay2Game: string,
    userId: string,
    serverId?: string | null,
  ): Promise<any> {
    const params = new URLSearchParams({
      game: bay2Game,
      userid: userId,
    });
    if (serverId) {
      params.set('serverid', serverId);
    }

    const targetUrl = `${this.bay2CheckIdUrl}?${params.toString()}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'SakuraAPI-Gateway/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return await response.json();
    } catch (err: any) {
      clearTimeout(timeout);
      throw err;
    }
  }

  /**
   * Fallback Game ID validation via Bay2Game
   */
  private async checkIdBay2GameFallback(
    game: string,
    userId: string,
    serverId?: string | null,
  ): Promise<CheckIdResult> {
    const cleanGame = (game || '').toLowerCase().trim();
    const isFreeFire =
      cleanGame === 'ff' ||
      cleanGame.includes('free-fire') ||
      cleanGame.includes('freefire') ||
      cleanGame.includes('fflikes') ||
      cleanGame.startsWith('ff');

    // Map to Bay2Game code for fallback
    const bay2CodeMap: Record<string, string> = {
      'ff': 'freefire_global',
      'free-fire': 'freefire_global',
      'mlbb': 'mlbb',
      'mobile-legends': 'mlbb',
      'genshin-impact': 'genshin_impact',
      'pubgm': 'pubgm_global',
      'pubg-mobile': 'pubgm_global',
      'hok': 'honor_of_kings',
      'honor-of-kings': 'honor_of_kings',
    };
    let bay2Game = isFreeFire ? 'freefire_global' : (bay2CodeMap[cleanGame] || cleanGame);

    this.logger.log(`🔍 Checking Game ID via Bay2Game (Fallback): ${bay2Game} - ${userId}`);

    try {
      let json = await this.querySingleBay2Game(bay2Game, userId, serverId);

      // Free Fire multi-region fallback: If Global fails, automatically check SG region
      if (isFreeFire && (!json || (json.status !== 'APPROVED' && json.status !== 'SUCCESS'))) {
        this.logger.log(`🔄 Free Fire Global not found, trying Free Fire SG for ${userId}...`);
        try {
          const jsonSg = await this.querySingleBay2Game('freefire_sg', userId, serverId);
          if (jsonSg && (jsonSg.status === 'APPROVED' || jsonSg.status === 'SUCCESS' || jsonSg.username)) {
            json = jsonSg;
            bay2Game = 'freefire_sg';
            this.logger.log(`✓ Free Fire SG verified player: ${json.username} (${userId})`);
          }
        } catch (sgErr: any) {
          this.logger.warn(`Failed checking Free Fire SG fallback: ${sgErr.message}`);
        }
      }

      const status = json.status?.toString().toUpperCase();
      const isValid =
        (status === 'SUCCESS' || status === 'APPROVED' || status === 'OK' || status === '200') &&
        Boolean(json.username);

      // If Bay2Game says "Invalid game code" or "game is inactive", validator does not support this game.
      // Do NOT block customer orders for unindexed/custom games (like Likes, Custom packs, etc.)
      if (!isValid && json.message && (
        json.message.toLowerCase().includes('invalid game') ||
        json.message.toLowerCase().includes('game is inactive') ||
        json.message.toLowerCase().includes('game not found')
      )) {
        this.logger.log(`ℹ️ Validator does not support game code '${bay2Game}'. Passing through order without blocking.`);
        return {
          valid: true,
          username: null,
          region: null,
          gameTitle: null,
          gameCode: game,
          userId: userId,
          serverId: serverId || null,
          message: 'Game not indexed by validator; passed through',
          developer: 'SakuraAPI',
          raw: this.sanitizeRaw(json),
        };
      }

      return {
        valid: isValid,
        username: json.username || null,
        region: json.region || null,
        gameTitle: json.game_title || null,
        gameCode: game,
        userId: userId,
        serverId: serverId || null,
        message: json.message || (isValid ? 'Player ID verified successfully' : 'Player ID not found or invalid'),
        developer: 'SakuraAPI',
        raw: this.sanitizeRaw(json),
      };
    } catch (err: any) {
      this.logger.error(`❌ Bay2Game fallback error: ${err.message}`);

      if (err.name === 'AbortError') {
        throw new HttpException(
          {
            code: 'PROVIDER_TIMEOUT',
            message: 'Game ID validation provider timed out. Please try again.',
          },
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }

      throw new HttpException(
        {
          code: 'CHECK_ID_ERROR',
          message: 'Unable to validate player ID with upstream provider at this time.',
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  /**
   * Retrieves available game categories from SoraTopup with 1-hour in-memory cache
   */
  async getCategories(): Promise<Bay2GameCategory[]> {
    const now = Date.now();
    if (this.cachedCategories && this.categoriesExpiresAt > now) {
      return this.cachedCategories;
    }

    try {
      this.logger.log(`🔄 Fetching fresh categories from SoraTopup Check-ID...`);
      const response = await fetch(`${this.soraCheckIdUrl}/games`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.soraApiKey}`,
          'Accept': 'application/json',
          'User-Agent': 'SakuraAPI-CheckId/1.0',
        },
      });

      if (response.ok) {
        const json = await response.json();
        if (json.ok && Array.isArray(json.games)) {
          const mapped: Bay2GameCategory[] = json.games.map((g: any) => ({
            gameCode: g.id,
            name: g.name,
            description: `${g.name} Player ID Verification`,
            imageUrl: '',
            gameFields: g.zone === 'required' ? ['userid', 'serverid'] : ['userid'],
          }));

          this.cachedCategories = mapped;
          this.categoriesExpiresAt = now + 60 * 60 * 1000; // 1 hour
          return mapped;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not fetch games from SoraTopup: ${err.message}`);
    }

    // Fallback: Bay2Game categories
    return this.getCategoriesBay2GameFallback();
  }

  /**
   * Fallback categories fetch from Bay2Game
   */
  private async getCategoriesBay2GameFallback(): Promise<Bay2GameCategory[]> {
    const targetUrl = `${this.bay2ApiUrl}/categories?api_key=${this.bay2ApiKey}`;
    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'SakuraAPI-Gateway/1.0',
        },
      });
      if (!response.ok) {
        return this.cachedCategories || [];
      }
      const json = await response.json();
      if (json.status !== 'success' || !Array.isArray(json.categories)) {
        return this.cachedCategories || [];
      }
      const mapped: Bay2GameCategory[] = json.categories.map((c: any) => ({
        gameCode: c.game_code,
        name: c.name,
        description: c.description || '',
        imageUrl: c.image_url || '',
        gameFields: c.game_fields || ['userid'],
      }));
      this.cachedCategories = mapped;
      this.categoriesExpiresAt = Date.now() + 60 * 60 * 1000;
      return mapped;
    } catch {
      return this.cachedCategories || [];
    }
  }
}

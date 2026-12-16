import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { RedisOptions } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const host = this.configService.get<string>('REDIS_HOST', '127.0.0.1');
    const port = Number(this.configService.get<number>('REDIS_PORT', 6379));
    const password = this.configService.get<string>('REDIS_PASSWORD', '');

    const redisOptions: RedisOptions = {
      host,
      port,
      password: password || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: null, // Critical requirement for BullMQ compatibility
      connectTimeout: 5000,
      retryStrategy: (times) => {
        const delay = Math.min(times * 100, 3000);
        return delay;
      },
    };

    try {
      this.client = new Redis(redisOptions);

      this.client.on('connect', () => {
        this.isConnected = true;
        this.logger.log(`✓ Redis connected successfully (${host}:${port})`);
      });

      this.client.on('ready', () => {
        this.isConnected = true;
      });

      this.client.on('error', (err) => {
        this.isConnected = false;
        this.logger.warn(`⚠️ Redis connection warning: ${err.message}`);
      });

      this.client.on('close', () => {
        this.isConnected = false;
      });

      await this.client.connect().catch((err) => {
        this.logger.warn(`⚠️ Initial Redis connection failed: ${err.message}. Operating in fallback mode.`);
      });
    } catch (err: any) {
      this.logger.warn(`⚠️ Failed to initialize Redis client: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => {});
      this.client = null;
      this.isConnected = false;
    }
  }

  /**
   * Returns whether Redis is connected and ready
   */
  isReady(): boolean {
    return this.isConnected && this.client !== null && this.client.status === 'ready';
  }

  /**
   * Gets the underlying ioredis client (useful for BullMQ)
   */
  getClient(): Redis | null {
    return this.client;
  }

  /**
   * Gets Redis connection options for external libraries like BullMQ
   */
  getConnectionOptions(): RedisOptions {
    const host = this.configService.get<string>('REDIS_HOST', '127.0.0.1');
    const port = Number(this.configService.get<number>('REDIS_PORT', 6379));
    const password = this.configService.get<string>('REDIS_PASSWORD', '');

    return {
      host,
      port,
      password: password || undefined,
      maxRetriesPerRequest: null,
    };
  }

  /**
   * Generic GET with automatic JSON deserialization
   */
  async get<T>(key: string): Promise<T | null> {
    if (!this.client || !this.isConnected) return null;
    try {
      const data = await this.client.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (err: any) {
      this.logger.debug(`Redis GET error for key ${key}: ${err.message}`);
      return null;
    }
  }

  /**
   * Generic SET with automatic JSON serialization and optional TTL
   */
  async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.set(key, serialized, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, serialized);
      }
    } catch (err: any) {
      this.logger.debug(`Redis SET error for key ${key}: ${err.message}`);
    }
  }

  /**
   * Deletes a specific key
   */
  async del(key: string): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      await this.client.del(key);
    } catch (err: any) {
      this.logger.debug(`Redis DEL error for key ${key}: ${err.message}`);
    }
  }

  /**
   * Deletes keys matching a wildcard pattern
   */
  async delPattern(pattern: string): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } catch (err: any) {
      this.logger.debug(`Redis delPattern error: ${err.message}`);
    }
  }

  // ==========================================
  // Domain Caching: Reseller Auth
  // ==========================================

  getAuthKey(keyHash: string): string {
    return `auth:apikey:${keyHash}`;
  }

  async getCachedApiKeyAuth(keyHash: string): Promise<any | null> {
    return this.get(this.getAuthKey(keyHash));
  }

  async setCachedApiKeyAuth(keyHash: string, data: any, ttl = 300): Promise<void> {
    await this.set(this.getAuthKey(keyHash), data, ttl);
  }

  async invalidateApiKeyAuth(keyHash: string): Promise<void> {
    await this.del(this.getAuthKey(keyHash));
  }

  // ==========================================
  // Domain Caching: Reseller Balance
  // ==========================================

  getBalanceKey(resellerId: string): string {
    return `balance:reseller:${resellerId}`;
  }

  async getCachedResellerBalance(resellerId: string): Promise<number | null> {
    const raw = await this.get<{ balance: number }>(this.getBalanceKey(resellerId));
    if (raw && typeof raw.balance === 'number') {
      return raw.balance;
    }
    return null;
  }

  async setCachedResellerBalance(resellerId: string, balance: number, ttl = 60): Promise<void> {
    await this.set(this.getBalanceKey(resellerId), { balance }, ttl);
  }

  async invalidateResellerBalance(resellerId: string): Promise<void> {
    await this.del(this.getBalanceKey(resellerId));
  }

  // ==========================================
  // Domain Caching: Game Catalog
  // ==========================================

  getCatalogKey(gameCode: string): string {
    return `catalog:game:${gameCode.toLowerCase()}`;
  }

  async getCachedCatalog(gameCode: string): Promise<any | null> {
    return this.get(this.getCatalogKey(gameCode));
  }

  async setCachedCatalog(gameCode: string, data: any, ttl = 600): Promise<void> {
    await this.set(this.getCatalogKey(gameCode), data, ttl);
  }

  async invalidateCatalog(gameCode?: string): Promise<void> {
    if (gameCode) {
      await this.del(this.getCatalogKey(gameCode));
    } else {
      await this.delPattern('catalog:game:*');
    }
  }
}

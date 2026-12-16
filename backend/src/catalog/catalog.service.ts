import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GameQueryDto } from './dto/game-query.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getGames(query: GameQueryDto) {
    const hasSearch = Boolean(query.search && query.search.trim());
    const cacheKey = !hasSearch
      ? `catalog:games:list:${(query.category || 'all').toLowerCase().trim()}`
      : null;

    if (cacheKey) {
      const cached = await this.redisService.get<any[]>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const where: Prisma.GameWhereInput = {
      status: { not: 'INACTIVE' },
    };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const games = await this.prisma.game.findMany({
      where,
      include: {
        _count: {
          select: { products: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const result = games.map((g) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      category: g.category,
      iconUrl: g.iconUrl,
      providerGameCode: g.providerGameCode,
      requiresServerId: g.requiresServerId,
      serverIdLabel: g.serverIdLabel,
      playerIdLabel: g.playerIdLabel,
      status: g.status,
      productCount: g._count.products,
      updatedAt: g.updatedAt,
    }));

    if (cacheKey) {
      await this.redisService.set(cacheKey, result, 60);
    }

    return result;
  }

  async getGameByCode(code: string) {
    const cleanCode = code.toLowerCase().trim();

    // 1. Fast Redis cache lookup (< 1ms)
    const cached = await this.redisService.getCachedCatalog(cleanCode);
    if (cached) {
      return cached;
    }

    const game = await this.prisma.game.findFirst({
      where: {
        OR: [
          { code: cleanCode },
          { code: cleanCode === 'robux' ? 'roblox' : cleanCode },
          { providerGameCode: cleanCode },
        ],
      },
      include: {
        products: {
          where: { status: 'AVAILABLE' },
          orderBy: [{ slot: 'asc' }, { resellerPrice: 'asc' }],
        },
      },
    });

    if (!game) {
      throw new NotFoundException(`Game '${code}' not found`);
    }

    // Cache game catalog for 10 minutes (600s)
    await this.redisService.setCachedCatalog(cleanCode, game, 600);

    return game;
  }

  async getProductsByGame(gameCode: string, resellerId?: string) {
    // Reuse Redis-cached game + available products (< 1ms)
    const game = await this.getGameByCode(gameCode);
    const products: any[] = Array.isArray(game.products) ? game.products : [];

    // Check if reseller has custom markup (minimal select + 60s Redis cache)
    let markupPercentage = 0;
    let fixedMarkup = 0;

    if (resellerId) {
      const markupKey = `reseller:markup:${resellerId}`;
      let cachedMarkup = await this.redisService.get<{ pct: number; fixed: number }>(markupKey);
      if (!cachedMarkup) {
        const reseller = await this.prisma.reseller.findUnique({
          where: { id: resellerId },
          select: { markupPercentage: true, fixedMarkup: true },
        });
        cachedMarkup = {
          pct: Number(reseller?.markupPercentage) || 0,
          fixed: Number(reseller?.fixedMarkup) || 0,
        };
        await this.redisService.set(markupKey, cachedMarkup, 60);
      }
      markupPercentage = cachedMarkup.pct;
      fixedMarkup = cachedMarkup.fixed;
    }

    return products.map((p) => {
      const basePrice = Number(p.resellerPrice);
      // Calculate dynamic price based on reseller configuration
      const effectivePrice = Number((basePrice * (1 + markupPercentage / 100) + fixedMarkup).toFixed(4));

      return {
        id: p.id,
        code: p.code,
        name: p.name,
        iconUrl: p.iconUrl || null,
        slot: (p as any).slot ?? 1,
        gameCode: game.code,
        gameName: game.name,
        price: effectivePrice,
        currency: 'USD',
        status: p.status,
        providerPrice: p.providerPrice,
      };
    });
  }
}

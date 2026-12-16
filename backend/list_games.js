const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const games = await prisma.game.findMany({
    include: {
      products: true,
    },
  });
  console.log(JSON.stringify(games.map(g => ({
    id: g.id,
    code: g.code,
    name: g.name,
    provider: g.provider,
    providerGameCode: g.providerGameCode,
    requiresServerId: g.requiresServerId,
    prodCount: g.products.length,
    products: g.products.map(p => ({
      code: p.code,
      name: p.name,
      providerPrice: p.providerPrice,
      resellerPrice: p.resellerPrice,
      providerProductId: p.providerProductId,
      slot: p.slot,
      status: p.status,
    }))
  })), null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());

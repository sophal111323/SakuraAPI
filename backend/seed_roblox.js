const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const robuxProducts = [
  { cardId: '100_robux', name: '100 Robux', cost: 1.78, sell: 1.88, slot: 1 },
  { cardId: '275_robux', name: '275 Robux', cost: 2.75, sell: 2.85, slot: 2 },
  { cardId: '50000_idr', name: '279 Robux', cost: 2.79, sell: 2.89, slot: 3 },
  { cardId: '360_robux', name: '360 Robux', cost: 3.60, sell: 3.70, slot: 4 },
  { cardId: '65000_idr', name: '362 Robux', cost: 3.62, sell: 3.72, slot: 5 },
  { cardId: '555_robux', name: '555 Robux', cost: 5.48, sell: 5.58, slot: 6 },
  { cardId: '100000_idr', name: '557 Robux', cost: 5.50, sell: 5.60, slot: 7 },
  { cardId: '1000_robux', name: '1000 Robux', cost: 9.40, sell: 9.50, slot: 8 },
  { cardId: '2500_robux', name: '2500 Robux', cost: 23.86, sell: 23.96, slot: 9 },
  { cardId: '5250_robux', name: '5250 Robux', cost: 48.11, sell: 48.21, slot: 10 },
  { cardId: '11000_robux', name: '11000 Robux', cost: 95.90, sell: 96.00, slot: 11 },
];

async function main() {
  console.log('Seeding Roblox game and Robux packages...');
  
  // Upsert Game
  const game = await prisma.game.upsert({
    where: { code: 'roblox' },
    update: {
      name: 'Roblox (Robux)',
      category: 'Gift Card',
      iconUrl: '/games/roblox.svg',
      provider: 'FROZENYUKI',
      providerGameCode: 'robux',
      requiresServerId: false,
      serverIdLabel: null,
      playerIdLabel: 'Roblox Username / Contact',
      status: 'ACTIVE',
    },
    create: {
      code: 'roblox',
      name: 'Roblox (Robux)',
      category: 'Gift Card',
      iconUrl: '/games/roblox.svg',
      provider: 'FROZENYUKI',
      providerGameCode: 'robux',
      requiresServerId: false,
      serverIdLabel: null,
      playerIdLabel: 'Roblox Username / Contact',
      status: 'ACTIVE',
    },
  });
  console.log(`✓ Game created/updated: ${game.name} (${game.code}) [ID: ${game.id}]`);

  for (const item of robuxProducts) {
    const prod = await prisma.product.upsert({
      where: {
        gameId_code: {
          gameId: game.id,
          code: item.cardId,
        },
      },
      update: {
        name: item.name,
        provider: 'FROZENYUKI',
        providerPrice: item.cost.toString(),
        resellerPrice: item.sell.toString(),
        providerProductId: item.cardId,
        slot: item.slot,
        status: 'AVAILABLE',
        iconUrl: '/games/roblox.svg',
      },
      create: {
        gameId: game.id,
        code: item.cardId,
        name: item.name,
        provider: 'FROZENYUKI',
        providerPrice: item.cost.toString(),
        resellerPrice: item.sell.toString(),
        providerProductId: item.cardId,
        slot: item.slot,
        status: 'AVAILABLE',
        iconUrl: '/games/roblox.svg',
      },
    });
    console.log(`  ✓ Product [Slot ${prod.slot}] ${prod.name} (${prod.code}): Cost $${prod.providerPrice} -> Reseller $${prod.resellerPrice} (Profit +$0.10)`);
  }

  console.log('\nAll Robux packages seeded successfully!');
}

main().catch(console.error).finally(() => prisma.$disconnect());

const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.game.findMany({ select: { code: true, iconUrl: true } })
  .then(console.log)
  .finally(() => p.$disconnect());

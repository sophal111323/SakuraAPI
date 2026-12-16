import { Global, Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module';
import { PrismaModule } from '../prisma/prisma.module';
import { BalanceModule } from '../balance/balance.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ProviderModule } from '../provider/provider.module';
import { OrderQueueService } from './order-queue.service';
import { OrderWorkerService } from './order-worker.service';

@Global()
@Module({
  imports: [
    RedisModule,
    PrismaModule,
    BalanceModule,
    NotificationsModule,
    WebhooksModule,
    ProviderModule,
  ],
  providers: [OrderQueueService, OrderWorkerService],
  exports: [OrderQueueService],
})
export class QueueModule {}

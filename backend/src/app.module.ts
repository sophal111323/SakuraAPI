import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { ProviderModule } from './provider/provider.module';
import { BalanceModule } from './balance/balance.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { TransactionsModule } from './transactions/transactions.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { ResellerModule } from './reseller/reseller.module';
import { AdminModule } from './admin/admin.module';
import { CommonModule } from './common/common.module';
import { CheckIdModule } from './check-id/check-id.module';
import { FundingModule } from './funding/funding.module';
import { AvatarModule } from './avatar/avatar.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { ProfileModule } from './profile/profile.module';
import { TelegramModule } from './telegram/telegram.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
    PrismaModule,
    RedisModule,
    QueueModule,
    CommonModule,
    HealthModule,
    AuthModule,
    ProviderModule,
    BalanceModule,
    CheckIdModule,
    FundingModule,
    AvatarModule,
    CatalogModule,
    OrdersModule,
    TransactionsModule,
    ApiKeysModule,
    ResellerModule,
    AdminModule,
    WebhooksModule,
    ProfileModule,
    TelegramModule,
    NotificationsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}

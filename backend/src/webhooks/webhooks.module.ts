import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { ResellerCallbackService } from './reseller-callback.service';
import { BalanceModule } from '../balance/balance.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [BalanceModule, NotificationsModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, ResellerCallbackService],
  exports: [WebhooksService, ResellerCallbackService],
})
export class WebhooksModule {}


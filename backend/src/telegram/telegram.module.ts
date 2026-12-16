import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { TelegramController } from './telegram.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { FundingModule } from '../funding/funding.module';
import { CatalogModule } from '../catalog/catalog.module';

@Module({
  imports: [PrismaModule, FundingModule, CatalogModule],
  controllers: [TelegramController],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}

import { Module, Global } from '@nestjs/common';
import { SoraTopupService } from './soratopup.service';
import { SoraTopupPartnerService } from './soratopup-partner.service';
import { Bay2GameService } from './bay2game.service';
import { JlaStoreService } from './jlastore.service';

@Global()
@Module({
  providers: [SoraTopupService, SoraTopupPartnerService, Bay2GameService, JlaStoreService],
  exports: [SoraTopupService, SoraTopupPartnerService, Bay2GameService, JlaStoreService],
})
export class ProviderModule {}

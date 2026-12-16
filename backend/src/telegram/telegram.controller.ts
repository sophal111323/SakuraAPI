import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ResellerApiGuard } from '../auth/guards/reseller-api.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TelegramService } from './telegram.service';

@ApiTags('Telegram')
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  @Post('connect')
  @UseGuards(ResellerApiGuard)
  @ApiBearerAuth('api-key')
  @ApiOperation({ summary: 'Generate a 5-minute Telegram verification code' })
  async generateConnectCode(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to connect Telegram');
    }
    return this.telegramService.generateVerificationCode(resellerId);
  }

  @Get('status')
  @UseGuards(ResellerApiGuard)
  @ApiBearerAuth('api-key')
  @ApiOperation({ summary: 'Get current Telegram linking status' })
  async getStatus(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to view Telegram status');
    }
    return this.telegramService.getTelegramStatus(resellerId);
  }

  @Post('disconnect')
  @UseGuards(ResellerApiGuard)
  @ApiBearerAuth('api-key')
  @ApiOperation({ summary: 'Disconnect Telegram from reseller account' })
  async disconnect(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to disconnect Telegram');
    }
    return this.telegramService.disconnectTelegram(resellerId);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Telegram Bot API webhook endpoint' })
  async handleWebhook(
    @Body() update: any,
    @Req() req: any,
  ) {
    const secret =
      req.headers['x-telegram-bot-api-secret-token'] ||
      req.headers['X-Telegram-Bot-Api-Secret-Token'];
    return this.telegramService.handleWebhookUpdate(update, secret);
  }
}

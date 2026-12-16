import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  Query,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ResellerApiGuard } from '../auth/guards/reseller-api.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { NotificationQueryDto } from './dto/notification-query.dto';

@ApiTags('Notifications')
@ApiBearerAuth('api-key')
@UseGuards(ResellerApiGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('preferences')
  @ApiOperation({ summary: 'Get reseller notification preferences' })
  async getPreferences(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to view notification preferences');
    }
    return this.notificationsService.getPreferences(resellerId);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update reseller notification preferences' })
  async updatePreferences(
    @CurrentUser('resellerId') resellerId: string,
    @Body() dto: UpdatePreferencesDto,
  ) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to update notification preferences');
    }
    return this.notificationsService.updatePreferences(resellerId, dto);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get notification history for authenticated reseller' })
  async getHistory(
    @CurrentUser('resellerId') resellerId: string,
    @Query() query: NotificationQueryDto,
  ) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to view notifications');
    }
    return this.notificationsService.getHistory(resellerId, query);
  }

  @Post('test')
  @ApiOperation({ summary: 'Send a test notification to connected Telegram chat' })
  async sendTestNotification(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new ForbiddenException('Reseller profile required to send test notification');
    }
    return this.notificationsService.sendTestNotification(resellerId);
  }
}

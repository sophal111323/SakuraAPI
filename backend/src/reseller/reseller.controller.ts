import { Controller, Get, Post, Body, Query, UseGuards, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ResellerService } from './reseller.service';
import { ResellerApiGuard } from '../auth/guards/reseller-api.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UpdateWebhookDto } from './dto/update-webhook.dto';

@ApiTags('Reseller')
@Controller('reseller')
@UseGuards(ResellerApiGuard)
@ApiBearerAuth('api-key')
export class ResellerController {
  constructor(private readonly resellerService: ResellerService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current reseller profile information and balance' })
  @ApiResponse({ status: 200, description: 'Profile details, wallet balance, and order stats' })
  async getProfile(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new UnauthorizedException('Reseller account required');
    }
    return this.resellerService.getResellerProfile(resellerId);
  }

  @Get('profile')
  @ApiOperation({ summary: 'Alias for /reseller/me' })
  async getProfileAlias(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new UnauthorizedException('Reseller account required');
    }
    return this.resellerService.getResellerProfile(resellerId);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get live real-time reseller dashboard metrics and daily analytics' })
  @ApiQuery({ name: 'days', required: false, description: 'Number of days for analytics chart (default: 14)' })
  @ApiResponse({ status: 200, description: 'Live balance, order counts, spent amounts, daily analytics, and API counts' })
  async getDashboard(
    @CurrentUser('resellerId') resellerId: string,
    @CurrentUser() user: any,
    @Query('days') days?: string,
  ) {
    const effectiveResellerId = resellerId || user?.resellerId || user?.reseller?.id;
    if (!effectiveResellerId && user?.role !== 'ADMIN') {
      throw new UnauthorizedException('Only reseller accounts have access to reseller dashboard');
    }
    const parsedDays = days ? parseInt(days, 10) : 14;
    return this.resellerService.getDashboardMetrics(effectiveResellerId, parsedDays, user);
  }

  @Get('webhook')
  @ApiOperation({ summary: 'Get reseller webhook callback settings' })
  @ApiResponse({ status: 200, description: 'Current webhook URL and secret' })
  async getWebhookSettings(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new UnauthorizedException('Reseller account required');
    }
    return this.resellerService.getWebhookSettings(resellerId);
  }

  @Post('webhook')
  @ApiOperation({ summary: 'Update reseller webhook callback URL and secret' })
  @ApiResponse({ status: 200, description: 'Webhook settings updated' })
  async updateWebhook(
    @CurrentUser('resellerId') resellerId: string,
    @Body() dto: UpdateWebhookDto,
  ) {
    if (!resellerId) {
      throw new UnauthorizedException('Reseller account required');
    }
    return this.resellerService.updateWebhookSettings(
      resellerId,
      dto.webhookUrl || null,
      dto.regenerateSecret,
      dto.webhookSecret,
    );
  }

  @Post('webhook/test')
  @ApiOperation({ summary: 'Send test ping to configured reseller webhook URL' })
  @ApiResponse({ status: 200, description: 'Test ping delivery result' })
  async testWebhook(@CurrentUser('resellerId') resellerId: string) {
    if (!resellerId) {
      throw new UnauthorizedException('Reseller account required');
    }
    return this.resellerService.testWebhook(resellerId);
  }
}

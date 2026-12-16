import { Controller, Post, Body, Headers, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { WebhooksService } from './webhooks.service';
import { Request } from 'express';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('frozenyuki')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'FrozenYuki Webhook receiver for real-time order status callbacks' })
  @ApiResponse({ status: 200, description: 'Webhook received and processed safely' })
  async handleFrozenYuki(
    @Headers('x-frozenyuki-signature') signature: string | undefined,
    @Headers('x-signature') altSignature: string | undefined,
    @Req() req: Request,
    @Body() body: any,
  ) {
    const sig = signature || altSignature || (req.headers['signature'] as string);
    const rawBody = (req as any).rawBody || JSON.stringify(body);
    return this.webhooksService.handleFrozenYukiWebhook(sig, rawBody, body);
  }

  @Post(['jlastore', 'jla'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'JLASTORE Webhook / Callback receiver for real-time order status updates' })
  @ApiResponse({ status: 200, description: 'Callback received and processed safely with zero-loss refund on failure' })
  async handleJlaCallback(@Body() body: any) {
    return this.webhooksService.handleJlaWebhook(body);
  }
}


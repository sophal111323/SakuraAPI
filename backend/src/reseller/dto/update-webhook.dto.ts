import { IsOptional, IsString, IsUrl, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateWebhookDto {
  @ApiPropertyOptional({
    example: 'https://my-domain.com/api/webhooks/sakura',
    description: 'HTTPS URL on reseller server to receive order status callbacks',
  })
  @IsOptional()
  @IsString()
  webhookUrl?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether to generate a fresh HMAC-SHA256 signing secret',
  })
  @IsOptional()
  @IsBoolean()
  regenerateSecret?: boolean;

  @ApiPropertyOptional({
    example: 'my_custom_secret_key',
    description: 'Custom secret key for HMAC verification (optional)',
  })
  @IsOptional()
  @IsString()
  webhookSecret?: string;
}


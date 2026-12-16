import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateOrderDto {
  @ApiProperty({ example: 'mobile-legends', description: 'Unique Game Code identifier' })
  @IsString()
  @IsNotEmpty({ message: 'Game code is required' })
  game: string;

  @ApiProperty({ example: 'mlbb-86', description: 'Product denomination code' })
  @IsOptional()
  @IsString()
  product?: string;

  @ApiPropertyOptional({ example: 'mlbb-86', description: 'Alias for product' })
  @IsOptional()
  @IsString()
  product_code?: string;

  @ApiProperty({ example: '12345678', description: 'Player User ID or UID' })
  @IsOptional()
  @IsString()
  player_id?: string;

  @ApiPropertyOptional({ example: '12345678', description: 'Alias for player_id' })
  @IsOptional()
  @IsString()
  userid?: string;

  @ApiPropertyOptional({ example: '1234', description: 'Game Server ID / Zone ID (only for games that require it)' })
  @IsOptional()
  @IsString()
  server_id?: string;

  @ApiPropertyOptional({ example: '1234', description: 'Alias for server_id' })
  @IsOptional()
  @IsString()
  serverid?: string;

  @ApiPropertyOptional({ example: 'ORDER-100234', description: 'Reseller internal order ID for idempotency' })
  @IsOptional()
  @IsString()
  reseller_order_id?: string;

  @ApiPropertyOptional({
    example: 'https://my-reseller-store.com/api/webhooks/sakura',
    description: 'Custom Webhook URL to receive final order status callback',
  })
  @IsOptional()
  @IsString()
  callback_url?: string;
}

import { IsString, IsNotEmpty, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';

export class CreateProductDto {
  @ApiProperty({ example: 'hok-80', description: 'Product code' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: '80 Tokens', description: 'Denomination display name' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: '/api/v1/avatar/games/weeklylite_12345.png', description: 'Item logo URL' })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ example: 1.25, description: 'Default reseller price (USD)' })
  @IsNumber()
  @IsNotEmpty()
  resellerPrice: number;

  @ApiPropertyOptional({ example: 1.0, description: 'Provider cost price (USD)' })
  @IsOptional()
  @IsNumber()
  providerPrice?: number;

  @ApiPropertyOptional({ example: 'FROZENYUKI', description: 'Stock provider: FROZENYUKI | JLA | SORATOPUP_PARTNER' })
  @IsOptional()
  @IsString()
  provider?: string;

  @ApiPropertyOptional({ example: 'ff_my', description: 'Optional per-product provider game code override (e.g. ff_my, ff_sg, smile)' })
  @IsOptional()
  @IsString()
  providerGameCode?: string;

  @ApiPropertyOptional({ example: 'provider_item_123' })
  @IsOptional()
  @IsString()
  providerProductId?: string;

  @ApiPropertyOptional({ example: 1, description: 'Slot position where product stays' })
  @IsOptional()
  @IsNumber()
  slot?: number;

  @ApiPropertyOptional({ enum: ProductStatus, example: ProductStatus.AVAILABLE })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}

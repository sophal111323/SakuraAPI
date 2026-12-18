import { IsString, IsOptional, IsNumber, IsEnum, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import { ProviderRouteDto } from './create-product.dto';

export class UpdateProductDto {
  @ApiPropertyOptional({ example: '80 Tokens' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '/api/v1/avatar/games/weeklylite_12345.png' })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional({ example: 1.25 })
  @IsOptional()
  @IsNumber()
  resellerPrice?: number;

  @ApiPropertyOptional({ example: 1.0 })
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

  @ApiPropertyOptional({ type: [ProviderRouteDto], description: 'Multi-call bundle routes (calls all configured providers)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProviderRouteDto)
  providerRoutes?: ProviderRouteDto[];

  @ApiPropertyOptional({ example: 1, description: 'Slot position where product stays' })
  @IsOptional()
  @IsNumber()
  slot?: number;

  @ApiPropertyOptional({ enum: ProductStatus, example: ProductStatus.AVAILABLE })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}

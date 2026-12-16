import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ description: 'Enable or disable Order notifications' })
  @IsOptional()
  @IsBoolean()
  orders?: boolean;

  @ApiPropertyOptional({ description: 'Enable or disable Balance notifications' })
  @IsOptional()
  @IsBoolean()
  balance?: boolean;

  @ApiPropertyOptional({ description: 'Enable or disable API notifications' })
  @IsOptional()
  @IsBoolean()
  api?: boolean;

  @ApiPropertyOptional({ description: 'Enable or disable Commission notifications' })
  @IsOptional()
  @IsBoolean()
  commission?: boolean;

  @ApiPropertyOptional({ description: 'Enable or disable System notifications' })
  @IsOptional()
  @IsBoolean()
  system?: boolean;
}

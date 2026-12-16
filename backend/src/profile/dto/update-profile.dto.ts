import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfileDto {
  @ApiPropertyOptional({
    example: 'Sokphal Topup',
    description: 'Display name (2-40 characters, Khmer/English letters, numbers, spaces)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({
    example: 'Sokphal Topup',
    description: 'Alias for display name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  displayName?: string;

  @ApiPropertyOptional({
    example: 'sokphal_store',
    description: 'Unique username (3-20 chars, lowercase letters, numbers, underscore, starts with a letter)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  username?: string;
}

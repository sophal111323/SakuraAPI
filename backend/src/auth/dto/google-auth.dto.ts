import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class GoogleAuthDto {
  @ApiPropertyOptional({ description: 'Google ID Token (credential) from Google Identity Services' })
  @IsOptional()
  @IsString()
  credential?: string;

  @ApiPropertyOptional({ description: 'Authorization Code from Google OAuth2 redirect' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'Redirect URI used during authorization code flow' })
  @IsOptional()
  @IsString()
  redirectUri?: string;
}


import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ForbiddenException,
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ProfileService } from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { MAX_AVATAR_BYTES } from './image-processor.util';

@ApiTags('Profile')
@Controller('profile')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('api-key')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  /**
   * Verifies CSRF protection on state-changing endpoints:
   * Requires Bearer JWT token + either X-Requested-With custom header or same-site Origin/Referer
   */
  private verifyCsrfProtection(req: any): void {
    const xRequestedWith = req.headers?.['x-requested-with'];
    const origin = req.headers?.origin || req.headers?.referer || '';
    const authHeader = req.headers?.authorization || '';

    if (!authHeader.startsWith('Bearer ')) {
      throw new ForbiddenException({
        code: 'CSRF_ERROR',
        message: 'Missing Bearer authentication header.',
      });
    }

    if (xRequestedWith) {
      return;
    }

    if (origin) {
      const allowedPatterns = [
        /^https?:\/\/([a-z0-9-]+\.)?sakuraapi\.lol/i,
        /^https?:\/\/localhost(:\d+)?/i,
        /^https?:\/\/127\.0\.0\.1(:\d+)?/i,
      ];
      const isTrustedOrigin = allowedPatterns.some((re) => re.test(origin));
      if (!isTrustedOrigin) {
        throw new ForbiddenException({
          code: 'CSRF_ERROR',
          message: 'Untrusted request origin blocked by CSRF protection.',
        });
      }
    }
  }

  private extractIp(req: any): string {
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.connection?.remoteAddress || '127.0.0.1';
  }

  @Get('username-available')
  @ApiOperation({ summary: 'Check if a username is valid and available (rate limited)' })
  @ApiQuery({ name: 'u', required: true, description: 'Username candidate to check' })
  @ApiResponse({ status: 200, description: 'Availability result' })
  async checkUsernameAvailable(
    @Query('u') username: string,
    @CurrentUser('id') userId: string,
    @Req() req: any,
  ) {
    const ip = this.extractIp(req);
    this.profileService.enforceRateLimit(`uname_check_${userId}_${ip}`, 40, 60_000);
    return this.profileService.checkUsernameAvailability(username || '', userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update display name and/or username for the logged-in user' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
    @Req() req: any,
  ) {
    this.verifyCsrfProtection(req);
    const ip = this.extractIp(req);
    this.profileService.enforceRateLimit(`profile_patch_${userId}_${ip}`, 15, 60_000);
    return this.profileService.updateProfile(userId, dto, ip);
  }

  @Post('avatar')
  @ApiOperation({ summary: 'Upload and re-encode profile avatar (256x256 WebP, max 2 MB)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('avatar', {
      limits: {
        // Allow up to 6 MB into memory so our handler can return structured FILE_TOO_LARGE for > 2 MB
        fileSize: 6 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  async uploadAvatar(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    this.verifyCsrfProtection(req);
    const ip = this.extractIp(req);
    this.profileService.enforceRateLimit(`avatar_upload_${userId}_${ip}`, 10, 60_000);

    let buffer: Buffer | null = null;

    if (file && file.buffer) {
      buffer = file.buffer;
    } else if (body && typeof body.data === 'string') {
      const base64Clean = body.data.replace(/^data:image\/[\w+.-]+;base64,/, '');
      buffer = Buffer.from(base64Clean, 'base64');
    }

    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({
        code: 'INVALID_FILE_TYPE',
        message:
          'សូមជ្រើសរើសឯកសាររូបភាព (JPG, PNG, ឬ WebP) / No image file received. Please upload a JPG, PNG, or WebP file.',
      });
    }

    if (buffer.length > MAX_AVATAR_BYTES) {
      throw new PayloadTooLargeException({
        code: 'FILE_TOO_LARGE',
        message:
          'ទំហំរូបភាពធំពេក! អនុញ្ញាតត្រឹមតែ 2 MB ប៉ុណ្ណោះ / File size exceeds the 2 MB maximum limit.',
      });
    }

    return this.profileService.updateAvatar(userId, buffer, ip);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Remove custom profile avatar and revert to initial letter badge' })
  async deleteAvatar(@CurrentUser('id') userId: string, @Req() req: any) {
    this.verifyCsrfProtection(req);
    const ip = this.extractIp(req);
    this.profileService.enforceRateLimit(`avatar_delete_${userId}_${ip}`, 10, 60_000);
    return this.profileService.removeAvatar(userId, ip);
  }
}

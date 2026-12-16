import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  processAndStoreAvatar,
  deleteLocalAvatarIfExists,
} from './image-processor.util';

export const RESERVED_USERNAMES = new Set([
  'admin',
  'support',
  'sakura',
  'sakuraapi',
  'api',
  'root',
  'system',
  'official',
  'staff',
]);

// 7-day cooldown in milliseconds for username changes
export const USERNAME_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

// Maximum display name changes allowed per 24-hour day
export const MAX_NAME_CHANGES_PER_DAY = 5;

@Injectable()
export class ProfileService {
  // In-memory sliding window rate limiters for availability checks & profile writes
  private readonly rateLimitBuckets = new Map<string, number[]>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sliding-window rate limiter per key (user ID + IP)
   */
  public enforceRateLimit(key: string, maxRequests: number, windowMs: number) {
    const now = Date.now();
    const timestamps = (this.rateLimitBuckets.get(key) || []).filter(
      (t) => now - t < windowMs,
    );
    if (timestamps.length >= maxRequests) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message:
            'សំណើច្រើនពេក សូមរង់ចាំបន្តិចមុននឹងព្យាយាមម្តងទៀត / Too many requests. Please slow down and try again shortly.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    timestamps.push(now);
    this.rateLimitBuckets.set(key, timestamps);
  }

  /**
   * Sanitizes and validates display name:
   * - Trimmed, single spaces
   * - No HTML/script characters
   * - 2 to 40 characters
   * - Khmer script, English letters, numbers, and spaces only
   */
  public validateDisplayName(rawInput: string): string {
    if (typeof rawInput !== 'string') {
      throw new BadRequestException({
        code: 'INVALID_DISPLAY_NAME',
        message: 'ឈ្មោះបង្ហាញមិនត្រឹមត្រូវ / Invalid display name.',
      });
    }

    // Reject raw HTML or script characters outright
    if (/[<>'"&`\\/;{}()[\]]/.test(rawInput)) {
      throw new BadRequestException({
        code: 'INVALID_DISPLAY_NAME',
        message:
          'ឈ្មោះមិនអាចមានសញ្ញាពិសេស ឬកូដ HTML ឡើយ / Display name cannot contain HTML or script characters.',
      });
    }

    // Trim and collapse multiple spaces into a single space
    const sanitized = rawInput.trim().replace(/\s+/g, ' ');

    if (sanitized.length < 2 || sanitized.length > 40) {
      throw new BadRequestException({
        code: 'INVALID_DISPLAY_NAME',
        message:
          'ឈ្មោះត្រូវមានចន្លោះពី 2 ទៅ 40 តួអក្សរ / Display name must be between 2 and 40 characters.',
      });
    }

    // Allow Khmer characters (\u1780-\u17FF, \u19E0-\u19FF), English letters (a-zA-Z), numbers (0-9), and spaces
    const validPattern = /^[\u1780-\u17FF\u19E0-\u19FFa-zA-Z0-9 ]+$/;
    if (!validPattern.test(sanitized)) {
      throw new BadRequestException({
        code: 'INVALID_DISPLAY_NAME',
        message:
          'អនុញ្ញាតតែអក្សរខ្មែរ អង់គ្លេស លេខ និងដកឃ្លាប៉ុណ្ណោះ / Only Khmer letters, English letters, numbers, and spaces are allowed.',
      });
    }

    return sanitized;
  }

  /**
   * Normalizes and validates username format & reserved word rules:
   * - 3 to 20 characters
   * - Lowercase letters, numbers, and underscore only
   * - Must start with a lowercase letter (a-z)
   * - Not in RESERVED_USERNAMES
   */
  public validateUsernameFormat(rawUsername: string): {
    valid: boolean;
    normalized: string;
    code?: string;
    message?: string;
  } {
    const normalized = (rawUsername || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();

    if (!normalized || normalized.length < 3 || normalized.length > 20) {
      return {
        valid: false,
        normalized,
        code: 'INVALID_USERNAME',
        message:
          'Username ត្រូវមានចន្លោះពី 3 ទៅ 20 តួអក្សរ / Username must be 3–20 characters long.',
      };
    }

    if (!/^[a-z]/.test(normalized)) {
      return {
        valid: false,
        normalized,
        code: 'INVALID_USERNAME',
        message:
          'Username ត្រូវចាប់ផ្តើមដោយអក្សរ (a-z) / Username must start with a letter (a-z).',
      };
    }

    if (!/^[a-z][a-z0-9_]{2,19}$/.test(normalized)) {
      return {
        valid: false,
        normalized,
        code: 'INVALID_USERNAME',
        message:
          'ប្រើបានតែអក្សរតូច (a-z) លេខ (0-9) និងសញ្ញា (_) ប៉ុណ្ណោះ / Only lowercase letters, numbers, and underscores (_) are allowed.',
      };
    }

    if (RESERVED_USERNAMES.has(normalized)) {
      return {
        valid: false,
        normalized,
        code: 'RESERVED_USERNAME',
        message:
          'Username នេះត្រូវបានរក្សាទុកដោយប្រព័ន្ធ / This username is reserved by the system.',
      };
    }

    return { valid: true, normalized };
  }

  /**
   * Computes the default username handle for a user if `user.username` is not yet set
   */
  public resolveEffectiveUsername(user: {
    username?: string | null;
    telegram?: string | null;
    email: string;
    name: string;
  }): string {
    if (user.username) {
      return user.username.toLowerCase();
    }
    if (user.telegram) {
      return user.telegram.replace(/^@+/, '').toLowerCase();
    }
    if (user.email) {
      return user.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
    }
    return user.name.toLowerCase().replace(/[^a-z0-9_]/g, '');
  }

  /**
   * Checks live username availability (case-insensitive)
   */
  async checkUsernameAvailability(rawUsername: string, currentUserId: string) {
    const check = this.validateUsernameFormat(rawUsername);
    if (!check.valid) {
      return {
        available: false,
        username: check.normalized,
        code: check.code,
        reason: check.message,
      };
    }

    const candidate = check.normalized;

    const currentUser = await this.prisma.user.findUnique({
      where: { id: currentUserId },
      select: {
        id: true,
        username: true,
        telegram: true,
        email: true,
        name: true,
        usernameChangedAt: true,
      },
    });

    if (currentUser) {
      const currentEffective = this.resolveEffectiveUsername(currentUser);
      if (currentEffective === candidate) {
        return {
          available: true,
          isCurrent: true,
          username: candidate,
          reason: 'Username បច្ចុប្បន្នរបស់អ្នក / Your current username',
        };
      }
    }

    // Check case-insensitive uniqueness across users
    const existing = await this.prisma.user.findFirst({
      where: {
        id: { not: currentUserId },
        OR: [
          { username: { equals: candidate, mode: 'insensitive' } },
          { telegram: { equals: `@${candidate}`, mode: 'insensitive' } },
          { telegram: { equals: candidate, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });

    if (existing) {
      return {
        available: false,
        username: candidate,
        code: 'USERNAME_TAKEN',
        reason: 'មានគេប្រើរួចហើយ (Already taken)',
      };
    }

    return {
      available: true,
      isCurrent: false,
      username: candidate,
      reason: 'អាចប្រើបាន (Available)',
    };
  }

  /**
   * Updates display name and/or username for the logged-in user
   */
  async updateProfile(userId: string, dto: UpdateProfileDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { reseller: true },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const rawDisplayName = dto.displayName !== undefined ? dto.displayName : dto.name;
    const rawUsername = dto.username;

    let nextDisplayName: string | undefined;
    let nextUsername: string | undefined;
    let nextUsernameChangedAt: Date | undefined;

    const currentDisplayName = (user.displayName || user.name || '').trim();
    const currentEffectiveUsername = this.resolveEffectiveUsername(user);

    // 1. Validate & rate-limit Display Name if changed
    if (rawDisplayName !== undefined) {
      const validatedName = this.validateDisplayName(rawDisplayName);
      if (validatedName !== currentDisplayName) {
        // Enforce max 5 display name changes per day
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const todayNameChanges = await this.prisma.adminAction.count({
          where: {
            adminId: userId,
            action: 'PROFILE_NAME_CHANGED',
            createdAt: { gte: startOfToday },
          },
        });

        if (todayNameChanges >= MAX_NAME_CHANGES_PER_DAY) {
          throw new HttpException(
            {
              code: 'NAME_RATE_LIMITED',
              message:
                'អ្នកអាចប្តូរឈ្មោះបង្ហាញបានត្រឹមតែ 5 ដងប៉ុណ្ណោះក្នុងមួយថ្ងៃ / You can change your display name at most 5 times per day.',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        nextDisplayName = validatedName;
      }
    }

    // 2. Validate, check cooldown & uniqueness for Username if changed
    if (rawUsername !== undefined) {
      const formatCheck = this.validateUsernameFormat(rawUsername);
      if (!formatCheck.valid) {
        throw new BadRequestException({
          code: formatCheck.code || 'INVALID_USERNAME',
          message: formatCheck.message,
        });
      }

      const candidate = formatCheck.normalized;

      if (candidate !== currentEffectiveUsername) {
        // Check 7-day cooldown
        if (user.usernameChangedAt) {
          const elapsed = Date.now() - user.usernameChangedAt.getTime();
          if (elapsed < USERNAME_COOLDOWN_MS) {
            const nextAvailableDate = new Date(
              user.usernameChangedAt.getTime() + USERNAME_COOLDOWN_MS,
            );
            const formattedDate = nextAvailableDate.toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            throw new HttpException(
              {
                code: 'USERNAME_COOLDOWN',
                message: `អ្នកអាចប្តូរ Username បានតែម្តងក្នុងរយៈពេល 7 ថ្ងៃ។ អាចប្តូរម្តងទៀតនៅថ្ងៃទី ${formattedDate} / Username can only be changed once every 7 days (next available on ${formattedDate}).`,
                details: {
                  nextAvailableAt: nextAvailableDate.toISOString(),
                  lastChangedAt: user.usernameChangedAt.toISOString(),
                },
              },
              HttpStatus.TOO_MANY_REQUESTS,
            );
          }
        }

        // Check uniqueness (case-insensitive)
        const taken = await this.prisma.user.findFirst({
          where: {
            id: { not: userId },
            OR: [
              { username: { equals: candidate, mode: 'insensitive' } },
              { telegram: { equals: `@${candidate}`, mode: 'insensitive' } },
              { telegram: { equals: candidate, mode: 'insensitive' } },
            ],
          },
          select: { id: true },
        });

        if (taken) {
          throw new ConflictException({
            code: 'USERNAME_TAKEN',
            message:
              'Username នេះមានគេប្រើរួចហើយ សូមជ្រើសរើសឈ្មោះផ្សេង / This username is already taken.',
          });
        }

        nextUsername = candidate;
        nextUsernameChangedAt = new Date();
      }
    }

    // If nothing changed, return current profile state cleanly
    if (nextDisplayName === undefined && nextUsername === undefined) {
      return this.formatProfileResponse(user);
    }

    // Atomically update User and write Audit Log entries
    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: userId },
        data: {
          ...(nextDisplayName !== undefined
            ? {
                name: nextDisplayName,
                displayName: nextDisplayName,
              }
            : {}),
          ...(nextUsername !== undefined
            ? {
                username: nextUsername,
                usernameChangedAt: nextUsernameChangedAt,
              }
            : {}),
        },
        include: { reseller: true },
      });

      if (nextDisplayName !== undefined) {
        await tx.adminAction.create({
          data: {
            adminId: userId,
            action: 'PROFILE_NAME_CHANGED',
            targetEntity: 'UserProfile',
            targetId: userId,
            details: {
              oldName: currentDisplayName,
              newName: nextDisplayName,
            },
            ipAddress: ipAddress || '127.0.0.1',
          },
        });
      }

      if (nextUsername !== undefined) {
        await tx.adminAction.create({
          data: {
            adminId: userId,
            action: 'PROFILE_USERNAME_CHANGED',
            targetEntity: 'UserProfile',
            targetId: userId,
            details: {
              oldUsername: currentEffectiveUsername,
              newUsername: nextUsername,
              usernameChangedAt: nextUsernameChangedAt?.toISOString(),
            },
            ipAddress: ipAddress || '127.0.0.1',
          },
        });
      }

      return u;
    });

    return this.formatProfileResponse(updatedUser);
  }

  /**
   * Uploads, validates magic bytes, re-encodes to 256x256 WebP, deletes old avatar,
   * updates DB with cache-busted URL, and logs audit action.
   */
  async updateAvatar(userId: string, fileBuffer: Buffer, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { reseller: true },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const previousAvatarUrl = user.avatarUrl || user.reseller?.avatarUrl || null;
    const processed = await processAndStoreAvatar(fileBuffer, previousAvatarUrl);

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: userId },
        data: {
          avatarUrl: processed.publicUrl,
          avatarRemoved: false,
        },
        include: { reseller: true },
      });

      if (u.reseller) {
        await tx.reseller.update({
          where: { id: u.reseller.id },
          data: { avatarUrl: processed.publicUrl },
        });
      }

      await tx.adminAction.create({
        data: {
          adminId: userId,
          action: 'PROFILE_AVATAR_UPDATED',
          targetEntity: 'UserProfile',
          targetId: userId,
          details: {
            previousAvatarUrl,
            newAvatarUrl: processed.publicUrl,
            byteLength: processed.byteLength,
          },
          ipAddress: ipAddress || '127.0.0.1',
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        include: { reseller: true },
      });
    });

    return this.formatProfileResponse(updatedUser);
  }

  /**
   * Deletes the user's current avatar file, clears avatarUrl so the UI shows
   * the initial letter on a gradient background, and writes an audit log entry.
   */
  async removeAvatar(userId: string, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { reseller: true },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const previousAvatarUrl = user.avatarUrl || user.reseller?.avatarUrl || null;
    await deleteLocalAvatarIfExists(previousAvatarUrl);

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: userId },
        data: {
          avatarUrl: null,
          telegramPhotoUrl: null,
          avatarRemoved: true,
        },
        include: { reseller: true },
      });

      if (u.reseller) {
        await tx.reseller.update({
          where: { id: u.reseller.id },
          data: {
            avatarUrl: null,
            telegramPhotoUrl: null,
          },
        });
      }

      await tx.adminAction.create({
        data: {
          adminId: userId,
          action: 'PROFILE_AVATAR_REMOVED',
          targetEntity: 'UserProfile',
          targetId: userId,
          details: {
            previousAvatarUrl,
          },
          ipAddress: ipAddress || '127.0.0.1',
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        include: { reseller: true },
      });
    });

    return this.formatProfileResponse(updatedUser);
  }

  private formatProfileResponse(user: any) {
    const effectiveUsername = this.resolveEffectiveUsername(user);
    const cleanTg = (user.telegram || user.reseller?.telegram || '').replace(/^@/, '');
    const fallbackTgAvatar = cleanTg ? `/api/v1/avatar/${cleanTg}` : null;

    const resolvedAvatarUrl = user.avatarRemoved
      ? null
      : user.avatarUrl ||
        user.reseller?.avatarUrl ||
        user.telegramPhotoUrl ||
        fallbackTgAvatar;

    const nextUsernameChangeAt = user.usernameChangedAt
      ? new Date(user.usernameChangedAt.getTime() + USERNAME_COOLDOWN_MS).toISOString()
      : null;

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.displayName || user.name,
        displayName: user.displayName || user.name,
        username: effectiveUsername,
        usernameChangedAt: user.usernameChangedAt
          ? user.usernameChangedAt.toISOString()
          : null,
        nextUsernameChangeAt,
        telegram: user.telegram,
        role: user.role,
        status: user.status,
        avatarUrl: resolvedAvatarUrl,
        avatarRemoved: Boolean(user.avatarRemoved),
      },
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            companyName: user.reseller.companyName,
            telegram: user.reseller.telegram,
            avatarUrl: resolvedAvatarUrl,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            pricingTier: user.reseller.pricingTier,
          }
        : null,
    };
  }
}

import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Role, UserStatus } from '@prisma/client';

import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { TelegramAuthDto } from './dto/telegram-auth.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { Admin2faService } from './admin-2fa.service';
import { Verify2faDto, Resend2faDto } from './dto/verify-2fa.dto';
import { AdminAlertService } from '../common/services/admin-alert.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly admin2faService: Admin2faService,
    private readonly adminAlertService: AdminAlertService,
  ) {}

  async register(dto: RegisterDto) {
    const rawTg = dto.telegram.trim();
    const cleanTg = rawTg.startsWith('@') ? rawTg : `@${rawTg}`;
    const strippedTg = rawTg.replace(/^@/, '');

    // Check if Telegram account is already used
    const existingTg = await this.prisma.user.findFirst({
      where: {
        OR: [
          { telegram: rawTg },
          { telegram: cleanTg },
          { telegram: strippedTg },
        ],
      },
    });

    if (existingTg) {
      throw new ConflictException('This Telegram account is already registered. Please sign in or use another account.');
    }

    // Block disposable/fake/test domains if email is provided
    if (dto.email?.trim()) {
      const emailDomain = dto.email.split('@')[1]?.toLowerCase();
      const forbiddenDomains = ['example.com', 'example.org', 'example.net', 'test.com', 'mailinator.com', 'tempmail.com'];
      if (forbiddenDomains.includes(emailDomain) || emailDomain?.endsWith('.example')) {
        throw new BadRequestException('Invalid email domain. Please use a valid email address.');
      }
    }

    // Determine email (use provided or auto-generate based on telegram)
    const userEmail = dto.email?.trim()
      ? dto.email.toLowerCase().trim()
      : `${strippedTg.toLowerCase()}@telegram.sakuraapi.lol`;

    const existingEmail = await this.prisma.user.findUnique({
      where: { email: userEmail },
    });

    if (existingEmail) {
      throw new ConflictException('Email is already registered. Please provide another email or leave it blank.');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    // Atomically create user and reseller record
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: userEmail,
          telegram: cleanTg,
          passwordHash,
          name: dto.name.trim(),
          role: Role.RESELLER,
          status: UserStatus.ACTIVE,
        },
      });

      const reseller = await tx.reseller.create({
        data: {
          userId: user.id,
          companyName: dto.companyName?.trim() || null,
          telegram: cleanTg,
          balance: 0.0,
          currency: 'USD',
        },
      });

      return { user, reseller };
    });

    const token = this.generateToken(result.user);

    // Alert Admin about new reseller registration
    this.adminAlertService.notifyNewReseller({
      name: result.user.name,
      email: result.user.email,
      telegram: result.user.telegram,
      companyName: result.reseller.companyName,
      resellerId: result.reseller.id,
      method: 'Manual Registration',
    }).catch((err) => this.logger.warn(`Failed to send new reseller alert: ${err.message}`));

    const tgHandle = (result.user.telegram || '').replace(/^@/, '');
    const avatarUrl = tgHandle ? `/api/v1/avatar/${tgHandle}` : null;

    return {
      accessToken: token,
      user: {
        id: result.user.id,
        email: result.user.email,
        telegram: result.user.telegram,
        name: result.user.name,
        role: result.user.role,
        status: result.user.status,
        avatarUrl,
      },
      reseller: {
        id: result.reseller.id,
        balance: result.reseller.balance.toString(),
        currency: result.reseller.currency,
        companyName: result.reseller.companyName,
        telegram: result.reseller.telegram,
        avatarUrl,
      },
    };
  }

  private async verifyTurnstile(token?: string, ip?: string): Promise<boolean> {
    const secretKey = this.configService.get<string>('CLOUDFLARE_TURNSTILE_SECRET_KEY');
    if (!secretKey && !token) {
      return true;
    }

    // Default to configured or user Cloudflare Turnstile secret
    const secret = secretKey || '0x4AAAAAAF2CQMijA3ZZU75WEKhWoDmEspo';

    if (!token) {
      if (secretKey) {
        throw new BadRequestException('Cloudflare Turnstile token is required');
      }
      return true;
    }

    try {
      const formData = new URLSearchParams();
      formData.append('secret', secret);
      formData.append('response', token);
      if (ip && ip !== '127.0.0.1' && ip !== '::1') {
        formData.append('remoteip', ip);
      }

      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      });

      const data: any = await res.json();
      if (!data.success) {
        this.logger.warn(`Cloudflare Turnstile failed: ${JSON.stringify(data['error-codes'] || data)}`);
        return false;
      }
      return true;
    } catch (e: any) {
      this.logger.error(`Cloudflare Turnstile verification network error: ${e.message}`);
      return !secretKey;
    }
  }

  async login(dto: LoginDto, ip: string = '127.0.0.1', userAgent?: string) {
    if (dto.turnstileToken || this.configService.get<string>('CLOUDFLARE_TURNSTILE_SECRET_KEY')) {
      const isTurnstileValid = await this.verifyTurnstile(dto.turnstileToken, ip);
      if (!isTurnstileValid) {
        throw new BadRequestException('ការផ្ទៀងផ្ទាត់ Cloudflare Turnstile មិនត្រឹមត្រូវ (Turnstile Verification Failed)');
      }
    }

    const rawId = dto.email.trim();
    const rateLimitKey = `login_${ip}_${rawId.toLowerCase()}`;
    this.admin2faService.checkRateLimit(rateLimitKey);

    const withAt = rawId.startsWith('@') ? rawId : `@${rawId}`;
    const withoutAt = rawId.replace(/^@/, '');
    const fallbackEmail = `${withoutAt.toLowerCase()}@telegram.sakuraapi.lol`;

    // Find by Email, Username, Telegram handle, or Telegram fallback email
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: rawId.toLowerCase() },
          { username: { equals: withoutAt.toLowerCase(), mode: 'insensitive' } },
          { telegram: rawId },
          { telegram: withAt },
          { telegram: withoutAt },
          { email: fallbackEmail },
        ],
      },
      include: { reseller: true },
    });

    if (!user) {
      await this.admin2faService.recordFailedAttempt(rateLimitKey, ip, rawId);
      throw new UnauthorizedException('Invalid email/Telegram account or password');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      await this.admin2faService.recordFailedAttempt(rateLimitKey, ip, user.email);
      throw new UnauthorizedException('Invalid email/Telegram account or password');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is suspended or pending activation');
    }

    // If User is an ADMIN, enforce 2FA verification with 256-character rotating secret key
    if (user.role === Role.ADMIN) {
      const challenge = await this.admin2faService.createChallenge(
        {
          id: user.id,
          email: user.email,
          telegramId: user.telegramId,
          name: user.name,
        },
        ip,
        userAgent,
      );

      return {
        requires2FA: true,
        tempToken: challenge.tempToken,
        expiresIn: challenge.expiresIn,
        adminTelegramId: challenge.adminTelegramId,
        message: '2FA verification code and 256-character Secret Key sent to Admin Telegram Bot.',
      };
    }

    // Regular Reseller login
    this.admin2faService.clearRateLimit(rateLimitKey);
    const token = this.generateToken(user);
    const cleanTg = (user.telegram || user.reseller?.telegram || '').replace(/^@/, '');
    const avatarUrl = cleanTg ? `/api/v1/avatar/${cleanTg}` : null;

    if (user.role === Role.RESELLER && user.reseller) {
      this.adminAlertService.notifyResellerLogin({
        name: user.name,
        email: user.email,
        companyName: user.reseller.companyName,
        resellerId: user.reseller.id,
        balance: user.reseller.balance?.toString(),
        method: 'Email/Password Login',
        ip,
        userAgent,
      }).catch((err) => this.logger.warn(`Failed to send reseller login alert: ${err.message}`));
    }

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        telegram: user.telegram,
        name: user.name,
        role: user.role,
        status: user.status,
        avatarUrl,
      },
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            companyName: user.reseller.companyName,
            telegram: user.reseller.telegram,
            avatarUrl,
          }
        : null,
    };
  }

  async verifyAdmin2fa(dto: Verify2faDto, ip: string = '127.0.0.1') {
    const userId = await this.admin2faService.verifyChallenge(dto.tempToken, dto.code, ip);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { reseller: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account invalid or suspended');
    }

    const token = this.generateToken(user);
    const cleanTg = (user.telegram || user.reseller?.telegram || '').replace(/^@/, '');
    const avatarUrl = cleanTg ? `/api/v1/avatar/${cleanTg}` : null;

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        telegram: user.telegram,
        name: user.name,
        role: user.role,
        status: user.status,
        avatarUrl,
      },
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            companyName: user.reseller.companyName,
            telegram: user.reseller.telegram,
            avatarUrl,
          }
        : null,
    };
  }

  async resendAdmin2fa(dto: Resend2faDto, ip: string = '127.0.0.1') {
    return this.admin2faService.resendChallenge(dto.tempToken, ip);
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        reseller: {
          include: {
            apiKeys: {
              select: {
                id: true,
                name: true,
                keyPrefix: true,
                environment: true,
                status: true,
                rateLimitPerMinute: true,
                lastUsedAt: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const cleanTg = (user.telegram || user.reseller?.telegram || '').replace(/^@/, '');
    const fallbackTgAvatar = cleanTg ? `/api/v1/avatar/${cleanTg}` : null;
    const resolvedAvatarUrl = user.avatarRemoved
      ? null
      : user.avatarUrl ||
        user.reseller?.avatarUrl ||
        fallbackTgAvatar ||
        user.telegramPhotoUrl;
    const effectiveUsername =
      user.username ||
      (user.telegram ? user.telegram.replace(/^@/, '').toLowerCase() : null) ||
      (user.email ? user.email.split('@')[0].toLowerCase() : null);

    return {
      id: user.id,
      email: user.email,
      telegram: user.telegram,
      username: effectiveUsername,
      usernameChangedAt: user.usernameChangedAt ? user.usernameChangedAt.toISOString() : null,
      displayName: user.displayName || user.name,
      name: user.displayName || user.name,
      role: user.role,
      status: user.status,
      avatarUrl: resolvedAvatarUrl,
      avatarRemoved: Boolean(user.avatarRemoved),
      googleId: user.googleId,
      createdAt: user.createdAt,
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            companyName: user.reseller.companyName,
            telegram: user.reseller.telegram,
            avatarUrl: resolvedAvatarUrl,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            pricingTier: user.reseller.pricingTier,
            markupPercentage: user.reseller.markupPercentage.toString(),
            fixedMarkup: user.reseller.fixedMarkup.toString(),
            apiKeysCount: user.reseller.apiKeys.length,
            apiKeys: user.reseller.apiKeys,
          }
        : null,
    };
  }

  verifyTelegramHash(data: TelegramAuthDto): boolean {
    if (!data || !data.hash || !data.id) {
      return false;
    }

    const botToken =
      this.configService.get<string>('TELEGRAM_BOT_TOKEN') ||
      '8741230431:AAG-XybYzQvqT4YVYdQx8V8U_afE43Kippw';

    const checkArray: string[] = [];
    const fields: (keyof TelegramAuthDto)[] = ['auth_date', 'first_name', 'id', 'last_name', 'photo_url', 'username'];

    for (const key of fields) {
      if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
        checkArray.push(`${key}=${data[key]}`);
      }
    }

    checkArray.sort();
    const dataCheckString = checkArray.join('\n');

    const secretKey = crypto.createHash('sha256').update(botToken).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    return hash.toLowerCase() === data.hash.toLowerCase();
  }

  async telegramLogin(dto: TelegramAuthDto) {
    const isValid = this.verifyTelegramHash(dto);
    if (!isValid) {
      throw new UnauthorizedException('Telegram signature verification failed. Please try again.');
    }

    const tgId = dto.id.toString();
    const cleanUsername = dto.username ? `@${dto.username.replace(/^@/, '')}` : null;
    const fullName =
      [dto.first_name, dto.last_name].filter(Boolean).join(' ').trim() ||
      `Telegram User ${tgId}`;

    return this.createOrUpdateTelegramReseller({
      tgId,
      fullName,
      cleanUsername,
      photoUrl: dto.photo_url || null,
    });
  }

  async telegramOidcLogin(code: string, redirectUri: string) {
    const rawClientId =
      this.configService.get<string>('TELEGRAM_CLIENT_ID') || '8741230431';
    const rawClientSecret =
      this.configService.get<string>('TELEGRAM_CLIENT_SECRET') ||
      '5DBN0QMl3ic5Vv3P8znRCHbkfCxvYVNicMWvpmoC9JNdf3HxyTNaoQ';

    const clientId = rawClientId.replace(/['"\\\s]/g, '').trim();
    const clientSecret = rawClientSecret.replace(/['"\\\s]/g, '').trim();

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await fetch('https://oauth.telegram.org/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code.trim(),
        redirect_uri: redirectUri.trim(),
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error || !data.id_token) {
      console.error('Telegram OIDC error response:', data);
      throw new UnauthorizedException(
        data.error_description || data.error || 'Failed to exchange Telegram authorization code'
      );
    }

    // Decode id_token JWT (header.payload.signature)
    const parts = data.id_token.split('.');
    if (parts.length < 2) {
      throw new UnauthorizedException('Invalid ID token received from Telegram');
    }

    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    const tgId = (payload.sub || payload.id)?.toString();
    if (!tgId) {
      throw new UnauthorizedException('Missing Telegram ID in token');
    }

    const fullName = payload.name || `Telegram User ${tgId}`;
    const cleanUsername = payload.preferred_username
      ? `@${payload.preferred_username.replace(/^@/, '')}`
      : null;
    const photoUrl = payload.picture || null;

    return this.createOrUpdateTelegramReseller({
      tgId,
      fullName,
      cleanUsername,
      photoUrl,
    });
  }

  private async createOrUpdateTelegramReseller(params: {
    tgId: string;
    fullName: string;
    cleanUsername: string | null;
    photoUrl: string | null;
  }) {
    const { tgId, fullName, cleanUsername, photoUrl } = params;

    // Find existing user by telegramId, telegram handle, or fallback email
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { telegramId: tgId },
          cleanUsername ? { telegram: cleanUsername } : undefined,
          { email: `${tgId}@telegram.sakuraapi.lol` },
          { email: `${tgId}@telegram.jasmintopup.site` },
        ].filter(Boolean) as any,
      },
      include: { reseller: true },
    });

    const isNewUser = !user;

    if (!user) {
      const email = cleanUsername
        ? `${cleanUsername.replace('@', '').toLowerCase()}@telegram.sakuraapi.lol`
        : `${tgId}@telegram.sakuraapi.lol`;

      const randomPassword = crypto.randomBytes(16).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 10);

      user = await this.prisma.user.create({
        data: {
          email,
          name: fullName,
          telegramId: tgId,
          telegram: cleanUsername || `@id${tgId}`,
          telegramPhotoUrl: photoUrl,
          passwordHash,
          role: Role.RESELLER,
          status: UserStatus.ACTIVE,
          reseller: {
            create: {
              companyName: `${fullName.split(' ')[0]}'s Store`,
              telegram: cleanUsername || `@id${tgId}`,
              telegramId: tgId ? BigInt(tgId) : null,
              telegramPhotoUrl: photoUrl,
              balance: 0.0,
              currency: 'USD',
            },
          },
        },
        include: { reseller: true },
      });
    } else {
      // Update missing telegram fields if needed
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          telegramId: tgId,
          telegramPhotoUrl: photoUrl || user.telegramPhotoUrl,
          telegram: user.telegram || cleanUsername,
        },
      });
    }

    if (isNewUser) {
      this.adminAlertService.notifyNewReseller({
        name: user.name,
        email: user.email,
        telegram: user.telegram,
        companyName: user.reseller?.companyName,
        resellerId: user.reseller?.id || '',
        method: 'Telegram Widget Signup',
      }).catch((err) => this.logger.warn(`Failed to send new reseller alert: ${err.message}`));
    } else if (user.role === Role.RESELLER && user.reseller) {
      this.adminAlertService.notifyResellerLogin({
        name: user.name,
        email: user.email,
        companyName: user.reseller.companyName,
        resellerId: user.reseller.id,
        balance: user.reseller.balance?.toString(),
        method: 'Telegram Widget Login',
        ip: 'Telegram Widget',
        userAgent: 'Telegram',
      }).catch((err) => this.logger.warn(`Failed to send login alert: ${err.message}`));
    }

    const token = this.generateToken(user);

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        telegram: user.telegram,
        telegramPhotoUrl: user.telegramPhotoUrl,
        avatarUrl: user.avatarUrl || photoUrl,
        role: user.role,
        status: user.status,
      },
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            companyName: user.reseller.companyName,
            telegram: user.reseller.telegram,
            avatarUrl: user.reseller.avatarUrl || photoUrl,
          }
        : null,
    };
  }

  async googleLogin(dto: GoogleAuthDto) {
    let googleId: string = '';
    let email: string = '';
    let name: string = '';
    let avatarUrl: string | null = null;

    if (dto.credential) {
      // 1. Verify Google ID token strictly via Google's tokeninfo API
      try {
        const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.credential.trim())}`);
        if (res.ok) {
          const data = await res.json();
          if (data.sub && data.email) {
            googleId = data.sub;
            email = data.email.toLowerCase().trim();
            name = data.name || data.given_name || email.split('@')[0];
            avatarUrl = data.picture || null;
          } else {
            throw new UnauthorizedException('Google ID token is missing required claims (sub/email)');
          }
        } else {
          const errData = await res.text();
          console.error('Google tokeninfo rejected token:', errData);
          throw new UnauthorizedException('Invalid or expired Google token');
        }
      } catch (err: any) {
        console.error('Error verifying Google ID token:', err.message || err);
        throw new UnauthorizedException(
          err instanceof UnauthorizedException
            ? err.message
            : 'Google ID token verification failed. Please try again.',
        );
      }

      if (!email || !googleId) {
        throw new UnauthorizedException('Google ID token verification failed. Please try again.');
      }
    } else if (dto.code) {
      // 2. Exchange authorization code with Google OAuth2
      const clientId =
        this.configService.get<string>('GOOGLE_CLIENT_ID') ||
        process.env.GOOGLE_CLIENT_ID ||
        '';
      const clientSecret =
        this.configService.get<string>('GOOGLE_CLIENT_SECRET') ||
        process.env.GOOGLE_CLIENT_SECRET ||
        '';

      if (!clientId || !clientSecret) {
        throw new BadRequestException(
          'Google OAuth client credentials are not configured in backend/.env. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        );
      }

      const redirectUri = (dto.redirectUri || '').trim();

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          code: dto.code.trim(),
          client_id: clientId.trim(),
          client_secret: clientSecret.trim(),
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        console.error('Google OAuth token exchange error:', tokenData);
        throw new UnauthorizedException(
          tokenData.error_description || tokenData.error || 'Failed to exchange Google authorization code',
        );
      }

      const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!userinfoRes.ok) {
        throw new UnauthorizedException('Failed to retrieve user profile from Google');
      }

      const userinfo = await userinfoRes.json();
      googleId = userinfo.sub;
      email = (userinfo.email || '').toLowerCase().trim();
      name = userinfo.name || userinfo.given_name || email.split('@')[0];
      avatarUrl = userinfo.picture || null;
    } else {
      throw new BadRequestException('Either Google credential (ID Token) or authorization code must be provided');
    }

    return this.createOrUpdateGoogleReseller({
      googleId,
      email,
      name,
      avatarUrl,
    });
  }

  private async createOrUpdateGoogleReseller(params: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl: string | null;
  }) {
    const { googleId, email, name, avatarUrl } = params;

    // Check if user exists by googleId or email
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId }, { email }],
      },
      include: { reseller: true },
    });

    const isNewGoogleUser = !user;

    if (!user) {
      const randomPassword = crypto.randomBytes(16).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 10);

      user = await this.prisma.user.create({
        data: {
          email,
          name,
          googleId,
          avatarUrl,
          passwordHash,
          role: Role.RESELLER,
          status: UserStatus.ACTIVE,
          reseller: {
            create: {
              companyName: `${name.split(' ')[0]}'s Store`,
              googleId,
              avatarUrl,
              balance: 0.0,
              currency: 'USD',
            },
          },
        },
        include: { reseller: true },
      });
    } else {
      // User exists - preserve custom avatarUrl / avatarRemoved and displayName
      const nextAvatarUrl = user.avatarRemoved
        ? null
        : user.avatarUrl || avatarUrl;
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId || googleId,
          avatarUrl: nextAvatarUrl,
          name: user.displayName || user.name || name,
        },
        include: { reseller: true },
      });

      if (!user.reseller) {
        await this.prisma.reseller.create({
          data: {
            userId: user.id,
            companyName: `${user.name.split(' ')[0]}'s Store`,
            googleId,
            avatarUrl: nextAvatarUrl,
            balance: 0.0,
            currency: 'USD',
          },
        });
        user = (await this.prisma.user.findUnique({
          where: { id: user.id },
          include: { reseller: true },
        }))!;
      } else if (!user.avatarRemoved && avatarUrl && !user.reseller.avatarUrl) {
        await this.prisma.reseller.update({
          where: { id: user.reseller.id },
          data: { avatarUrl: nextAvatarUrl, googleId },
        });
      }
    }

    if (isNewGoogleUser) {
      this.adminAlertService.notifyNewReseller({
        name: user.name,
        email: user.email,
        telegram: user.telegram,
        companyName: user.reseller?.companyName,
        resellerId: user.reseller?.id || '',
        method: 'Google OAuth Signup',
      }).catch((err) => this.logger.warn(`Failed to send new reseller alert: ${err.message}`));
    } else if (user.role === Role.RESELLER && user.reseller) {
      this.adminAlertService.notifyResellerLogin({
        name: user.name,
        email: user.email,
        companyName: user.reseller.companyName,
        resellerId: user.reseller.id,
        balance: user.reseller.balance?.toString(),
        method: 'Google OAuth Login',
        ip: 'Google OAuth',
        userAgent: 'Google Sign-In',
      }).catch((err) => this.logger.warn(`Failed to send login alert: ${err.message}`));
    }

    const token = this.generateToken(user);
    const effectiveAvatar = user.avatarRemoved ? null : user.avatarUrl || avatarUrl;
    const effectiveUsername =
      user.username ||
      (user.telegram ? user.telegram.replace(/^@/, '').toLowerCase() : null) ||
      (user.email ? user.email.split('@')[0].toLowerCase() : null);

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        username: effectiveUsername,
        usernameChangedAt: user.usernameChangedAt ? user.usernameChangedAt.toISOString() : null,
        displayName: user.displayName || user.name,
        name: user.displayName || user.name,
        role: user.role,
        status: user.status,
        avatarUrl: effectiveAvatar,
        avatarRemoved: Boolean(user.avatarRemoved),
        googleId: user.googleId,
      },
      reseller: user.reseller
        ? {
            id: user.reseller.id,
            balance: user.reseller.balance.toString(),
            currency: user.reseller.currency,
            companyName: user.reseller.companyName,
            avatarUrl: effectiveAvatar,
          }
        : null,
    };
  }

  private generateToken(user: { id: string; email: string; role: Role }) {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }
}

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import express, { json, urlencoded } from 'express';
import * as path from 'path';
import * as dns from 'dns';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

// Ensure DNS resolves IPv4 first for upstream API key IP whitelisting
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

// Ensure BigInt (Telegram ID, Chat ID) serializes cleanly to string in JSON responses
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Serve static files for uploaded game logos
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  // Body parser limits for logo uploads & base64 payloads, with rawBody for webhook HMAC signatures
  app.use(
    json({
      limit: '15mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(urlencoded({ extended: true, limit: '15mb' }));

  // Forward non-v1 webhook & profile paths if called directly
  app.use('/api/webhooks/frozenyuki', (req, _res, next) => {
    req.url = '/api/v1/webhooks/frozenyuki';
    next();
  });
  app.use('/api/telegram/webhook', (req, _res, next) => {
    req.url = '/api/v1/telegram/webhook';
    next();
  });
  app.use('/api/profile', (req, _res, next) => {
    req.url = `/api/v1/profile${req.url === '/' ? '' : req.url}`;
    next();
  });

  // Security headers & Anti-Proxy/Anti-Fingerprinting configuration
  app.use(
    helmet({
      contentSecurityPolicy: false, // Allows Swagger UI to render correctly
      crossOriginEmbedderPolicy: false,
      hidePoweredBy: true,
      noSniff: true,
      xssFilter: true,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
    }),
  );

  // Disable X-Powered-By explicitly to block server stack fingerprinting
  (app.getHttpAdapter().getInstance() as any).disable('x-powered-by');

  // Smart Caching & Security Headers (allow 24h caching for static game/product logos & avatars, no-store for dynamic API)
  app.use((req: any, res: any, next: any) => {
    const urlPath = String(req.path || req.url || '');
    const isStaticAsset =
      urlPath.startsWith('/uploads/') ||
      urlPath.startsWith('/api/v1/avatar/') ||
      urlPath.startsWith('/avatar/');

    if (isStaticAsset) {
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    } else {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.removeHeader('X-Powered-By');
    next();
  });

  // CORS
  const corsOrigin = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',')
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Cache-Control',
      'Pragma',
      'X-Signature',
      'X-Sakura-Signature',
      'X-Timestamp',
      'X-Request-Timestamp',
      'X-Nonce',
      'X-Request-Id',
    ],
  });

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Global validation & serialization
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global Filters & Interceptors
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  // Swagger Documentation Setup
  const config = new DocumentBuilder()
    .setTitle('SakuraAPI - Game Top-up Reseller Platform')
    .setDescription(
      'Enterprise API for automated game top-up distribution connecting resellers to upstream stock via SakuraAPI.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT or API Key',
        description: 'Enter your Reseller API Key or JWT token',
      },
      'api-key',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'SakuraAPI Documentation',
  });

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`🌸 SakuraAPI Backend is running on http://localhost:${port}/api/v1`);
  logger.log(`🌸 Swagger Docs available at http://localhost:${port}/api/docs`);
}

bootstrap();

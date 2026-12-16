import { Global, Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RateLimitService } from './rate-limit/rate-limit.service';
import { RateLimitGuard } from './rate-limit/rate-limit.guard';
import { ApiLoggingInterceptor } from './interceptors/api-logging.interceptor';
import { SecurityShieldMiddleware } from './security/security-shield.middleware';
import { AntiTamperGuard } from './security/anti-tamper.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminAlertService } from './services/admin-alert.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    RateLimitService,
    RateLimitGuard,
    AntiTamperGuard,
    SecurityShieldMiddleware,
    AdminAlertService,
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiLoggingInterceptor,
    },
  ],
  exports: [RateLimitService, RateLimitGuard, AntiTamperGuard, SecurityShieldMiddleware, AdminAlertService],
})
export class CommonModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Apply Security Shield against Burp Suite, scanners, and malicious proxies globally
    consumer.apply(SecurityShieldMiddleware).forRoutes('*');
  }
}

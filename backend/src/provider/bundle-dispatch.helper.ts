import { Logger } from '@nestjs/common';
import {
  ProviderOrderRequest,
  ProviderOrderResponse,
} from './interfaces/provider.interface';
import { SoraTopupService } from './soratopup.service';
import { SoraTopupPartnerService } from './soratopup-partner.service';
import { JlaStoreService } from './jlastore.service';

export interface BundleRouteItem {
  provider: string;
  gameCode?: string;
  productCode: string;
}

export interface BundleStepResult {
  step: number;
  provider: string;
  gameCode: string;
  productCode: string;
  status: 'SUCCESS' | 'PENDING' | 'FAILED';
  providerOrderId?: string;
  message?: string;
  rawData?: any;
}

export async function dispatchSingleProvider(
  provider: string,
  req: ProviderOrderRequest,
  services: {
    soraTopupService: SoraTopupService;
    soraTopupPartnerService: SoraTopupPartnerService;
    jlaStoreService: JlaStoreService;
  },
): Promise<ProviderOrderResponse> {
  const cleanProv = (provider || 'FROZENYUKI').toUpperCase().trim();
  if (cleanProv === 'JLA') {
    return services.jlaStoreService.createTopupOrder(req);
  }
  if (cleanProv === 'SORATOPUP_PARTNER') {
    return services.soraTopupPartnerService.createTopupOrder(req);
  }
  return services.soraTopupService.createTopupOrder(req);
}

/**
 * Resolves effective provider routes for a product (single route or Multi-Call bundle)
 */
export function resolveProductRoutes(params: {
  providerRoutes?: any;
  defaultProvider: string;
  defaultGameCode: string;
  defaultProductCode: string;
}): Array<{ provider: string; gameCode: string; productCode: string }> {
  const { providerRoutes, defaultProvider, defaultGameCode, defaultProductCode } = params;
  if (Array.isArray(providerRoutes) && providerRoutes.length > 0) {
    const valid = providerRoutes
      .filter((r) => r && r.provider && String(r.productCode || '').trim())
      .map((r) => ({
        provider: String(r.provider).toUpperCase().trim(),
        gameCode: String(r.gameCode || '').trim() || defaultGameCode,
        productCode: String(r.productCode).trim(),
      }));
    if (valid.length > 0) return valid;
  }
  return [
    {
      provider: (defaultProvider || 'FROZENYUKI').toUpperCase().trim(),
      gameCode: defaultGameCode,
      productCode: defaultProductCode,
    },
  ];
}

/**
 * Executes either a single-provider order or a Multi-Call / Bundle order (calling all configured providers in parallel).
 */
export async function executeProviderRoutes(params: {
  routes: Array<{ provider: string; gameCode: string; productCode: string }>;
  playerId: string;
  serverId?: string;
  orderNumber: string;
  services: {
    soraTopupService: SoraTopupService;
    soraTopupPartnerService: SoraTopupPartnerService;
    jlaStoreService: JlaStoreService;
  };
  logger?: Logger;
}): Promise<ProviderOrderResponse> {
  const { routes, playerId, serverId, orderNumber, services, logger } = params;

  if (routes.length <= 1) {
    const r = routes[0];
    return dispatchSingleProvider(
      r.provider,
      {
        gameCode: r.gameCode,
        productCode: r.productCode,
        playerId,
        serverId,
        partnerOrderId: orderNumber,
      },
      services,
    );
  }

  logger?.log(
    `📦 Multi-Call Bundle [${orderNumber}]: dispatching ${routes.length} provider calls in parallel`,
  );

  const stepResults: BundleStepResult[] = await Promise.all(
    routes.map(async (route, idx) => {
      const stepNum = idx + 1;
      const stepOrderId = `${orderNumber}-${stepNum}`;
      try {
        const res = await dispatchSingleProvider(
          route.provider,
          {
            gameCode: route.gameCode,
            productCode: route.productCode,
            playerId,
            serverId,
            partnerOrderId: stepOrderId,
          },
          services,
        );
        return {
          step: stepNum,
          provider: route.provider,
          gameCode: route.gameCode,
          productCode: route.productCode,
          status: res.status,
          providerOrderId: res.providerOrderId,
          message: res.message,
          rawData: res.rawData,
        };
      } catch (err: any) {
        return {
          step: stepNum,
          provider: route.provider,
          gameCode: route.gameCode,
          productCode: route.productCode,
          status: 'FAILED' as const,
          message: err?.message || 'Step dispatch error',
        };
      }
    }),
  );

  const failedSteps = stepResults.filter((s) => s.status === 'FAILED');
  const pendingSteps = stepResults.filter((s) => s.status === 'PENDING');
  const firstRef =
    stepResults.find((s) => s.providerOrderId)?.providerOrderId || orderNumber;

  if (failedSteps.length > 0 && pendingSteps.length === 0) {
    const firstErr = failedSteps[0];
    return {
      success: false,
      providerOrderId: firstRef,
      status: 'FAILED',
      message: `Bundle step ${firstErr.step}/${routes.length} (${firstErr.provider}) failed: ${firstErr.message || 'Rejected'}`,
      rawData: { isBundle: true, bundleSteps: stepResults },
    };
  }

  if (pendingSteps.length > 0) {
    return {
      success: true,
      providerOrderId: firstRef,
      status: 'PENDING',
      message: `Bundle ${routes.length} calls dispatched (${pendingSteps.length} processing)`,
      rawData: { isBundle: true, bundleSteps: stepResults },
    };
  }

  return {
    success: true,
    providerOrderId: firstRef,
    status: 'SUCCESS',
    message: `All ${routes.length} bundle top-up calls completed successfully`,
    rawData: { isBundle: true, bundleSteps: stepResults },
  };
}

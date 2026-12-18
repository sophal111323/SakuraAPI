export interface ProviderRouteConfig {
  provider: string;
  gameCode?: string;
  productCode: string;
}

export interface OrderDispatchJobData {
  orderId: string;
  orderNumber: string;
  resellerId: string;
  resellerOrderId?: string | null;
  gameId: string;
  gameCode: string;
  gameName: string;
  providerGameCode: string;
  productId: string;
  productCode: string;
  productName: string;
  providerProductId: string;
  provider: string;
  providerRoutes?: ProviderRouteConfig[] | null;
  playerId: string;
  serverId?: string | null;
  finalAmount: number;
  currentBalance: number;
  verifiedPlayerName?: string | null;
  isRobux: boolean;
  callbackUrl?: string | null;
  createdAt?: string | Date;
}

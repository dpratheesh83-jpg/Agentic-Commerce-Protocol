export type OrderStatus =
  | 'pending'
  | 'awaiting_approval'
  | 'authorized'
  | 'payment_link_created'
  | 'paid'
  | 'failed'
  | 'denied';

export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  pricePaise: number;
  currency: 'INR';
  category: string;
  platform: string;
  merchant: string;
  emoji: string;
  accent: string;
  tags: string[];
  attributes: Record<string, string | number>;
  stock: number;
  rating: number;
}

export interface CartItemInput {
  itemId: string;
  quantity: number;
}

export interface OrderLine {
  itemId: string;
  name: string;
  emoji: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  lines: OrderLine[];
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  authorizationRef?: string;
  paymentLinkId?: string;
  paymentLinkExpiresAt?: string;
  paymentId?: string;
  failureReason?: string;
}

export type AuthorizationStatus = 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';

export interface Authorization {
  id: string;
  orderId: string;
  amountPaise: number;
  reason: string;
  status: AuthorizationStatus;
  token?: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
}

export interface AuditEntry {
  id: string;
  sequence: number;
  timestamp: string;
  orderId: string | null;
  actor: string;
  action: string;
  status: 'success' | 'denied' | 'pending' | 'failed';
  message: string;
  metadata: Record<string, unknown>;
  previousHash: string;
  hash: string;
}

export interface AuthorizationResult {
  status: 'approved' | 'needs_human_confirmation' | 'denied';
  message: string;
  order: Order;
  authorization: Authorization;
}

export interface PaymentLinkResult {
  order: Order;
  paymentLinkId: string;
  paymentUrl: string;
  authorizationRef: string;
  message: string;
}

export interface CatalogQuery {
  query?: string;
  category?: string;
  platform?: string;
  maxPricePaise?: number;
}

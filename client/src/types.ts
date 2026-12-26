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

export interface CartLine {
  item: CatalogItem;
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

export interface Authorization {
  id: string;
  orderId: string;
  amountPaise: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';
  token?: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
}

export interface AuthorizationResult {
  status: 'approved' | 'needs_human_confirmation' | 'denied';
  message: string;
  order: Order;
  authorization: Authorization;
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

export interface ChatTrace {
  agent: string;
  message: string;
}

export interface ChatResult {
  reply: string;
  items: CatalogItem[];
  trace: ChatTrace[];
  recentOrders: Order[];
}

export interface AppConfig {
  currency: 'INR';
  taxRatePercent: number;
  autonomousStepUpThresholdPaise: number;
  hardPerTransactionCeilingPaise: number;
  authorizationTtlMinutes: number;
  testMode: boolean;
}

export interface Stats {
  catalogCount: number;
  orderCount: number;
  paidOrderCount: number;
  revenuePaise: number;
  awaitingApprovalCount: number;
  auditEntries: number;
}

export interface OrderDetail {
  order: Order;
  authorization: Authorization | null;
  audit: AuditEntry[];
}

export interface AuditResponse {
  entries: AuditEntry[];
  verification: { valid: boolean; entries: number; brokenAt?: number };
}

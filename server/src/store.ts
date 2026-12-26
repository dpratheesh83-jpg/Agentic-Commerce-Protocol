import { createHash, randomUUID } from 'node:crypto';
import { config } from './config.js';
import { seedCatalog } from './data.js';
import { HttpError } from './errors.js';
import type {
  AuditEntry,
  Authorization,
  AuthorizationResult,
  CatalogItem,
  CatalogQuery,
  CartItemInput,
  Order,
  PaymentLinkResult,
} from './types.js';

type AuditInput = Pick<AuditEntry, 'actor' | 'action' | 'status' | 'message'> & {
  orderId?: string;
  metadata?: Record<string, unknown>;
};

type AuditEntryWithoutHash = Omit<AuditEntry, 'hash'>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
}

function hashEntry(entry: AuditEntryWithoutHash): string {
  // Construct the payload in a stable order so verification is deterministic.
  const payload = {
    id: entry.id,
    sequence: entry.sequence,
    timestamp: entry.timestamp,
    orderId: entry.orderId,
    actor: entry.actor,
    action: entry.action,
    status: entry.status,
    message: entry.message,
    metadata: entry.metadata,
    previousHash: entry.previousHash,
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

/**
 * An intentionally small in-memory domain store. It is useful for a demo and
 * tests; the audit API is append-only and every entry is hash-chain linked.
 */
export class CommerceStore {
  private readonly catalog: CatalogItem[] = seedCatalog();
  private readonly orders = new Map<string, Order>();
  private readonly authorizations = new Map<string, Authorization>();
  private readonly audit: AuditEntry[] = [];

  constructor() {
    this.recordAudit({
      actor: 'system',
      action: 'catalog.seeded',
      status: 'success',
      message: `${this.catalog.length} demo catalog items loaded`,
      metadata: { itemCount: this.catalog.length },
    });
  }

  listItems(query: CatalogQuery = {}): CatalogItem[] {
    const search = query.query?.trim().toLowerCase();
    return this.catalog
      .filter((item) => {
        if (query.category && query.category !== 'all' && item.category !== query.category) return false;
        if (query.platform && query.platform !== 'all' && item.platform !== query.platform) return false;
        if (query.maxPricePaise !== undefined && item.pricePaise > query.maxPricePaise) return false;
        if (!search) return true;
        const haystack = [item.name, item.description, item.category, item.merchant, ...item.tags]
          .join(' ')
          .toLowerCase();
        return search.split(/\s+/).every((word) => haystack.includes(word));
      })
      .map(clone);
  }

  getItem(itemId: string): CatalogItem {
    const item = this.catalog.find((candidate) => candidate.id === itemId);
    if (!item) throw new HttpError(404, `Catalog item "${itemId}" was not found`, 'NOT_FOUND');
    return clone(item);
  }

  createOrder(input: { items: CartItemInput[]; userId?: string }): Order {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new HttpError(400, 'Add at least one item to the order', 'EMPTY_CART');
    }

    const quantities = new Map<string, number>();
    for (const line of input.items) {
      if (!line || typeof line.itemId !== 'string' || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) {
        throw new HttpError(400, 'Each cart line needs a valid item and a quantity from 1 to 20', 'INVALID_CART');
      }
      quantities.set(line.itemId, (quantities.get(line.itemId) || 0) + line.quantity);
    }

    const lines = [...quantities.entries()].map(([itemId, quantity]) => {
      const item = this.getItem(itemId);
      if (quantity > item.stock) {
        throw new HttpError(409, `Only ${item.stock} units of ${item.name} are available`, 'INSUFFICIENT_STOCK');
      }
      return {
        itemId: item.id,
        name: item.name,
        emoji: item.emoji,
        quantity,
        unitPricePaise: item.pricePaise,
        lineTotalPaise: item.pricePaise * quantity,
      };
    });

    const subtotalPaise = lines.reduce((total, line) => total + line.lineTotalPaise, 0);
    const taxPaise = Math.round(subtotalPaise * config.taxRate);
    const orderId = id('ord');
    const now = new Date().toISOString();
    const order: Order = {
      id: orderId,
      orderNumber: `ACP-${orderId.slice(-6).toUpperCase()}`,
      userId: input.userId?.trim() || config.demoUserId,
      lines,
      subtotalPaise,
      taxPaise,
      totalPaise: subtotalPaise + taxPaise,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(orderId, order);
    this.recordAudit({
      actor: 'shopper_agent',
      action: 'order.created',
      status: 'success',
      message: `Order ${order.orderNumber} created for ₹${(order.totalPaise / 100).toLocaleString('en-IN')}`,
      orderId,
      metadata: { itemCount: lines.length, totalPaise: order.totalPaise },
    });
    return clone(order);
  }

  getOrder(orderId: string): Order {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    return clone(order);
  }

  listOrders(): Order[] {
    return [...this.orders.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  requestAuthorization(orderId: string, reason: string): AuthorizationResult {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    if (order.status === 'authorized' && order.authorizationRef) {
      const existing = [...this.authorizations.values()].find((entry) => entry.token === order.authorizationRef);
      if (existing && existing.status === 'approved' && !existing.used && new Date(existing.expiresAt) > new Date()) {
        return {
          status: 'approved',
          message: 'This order already has a valid authorization.',
          order: clone(order),
          authorization: clone(existing),
        };
      }
    }
    if (!['pending', 'awaiting_approval'].includes(order.status)) {
      throw new HttpError(409, `An order in ${order.status} state cannot be authorized`, 'INVALID_STATE');
    }
    const cleanReason = reason?.trim() || '';
    if (cleanReason.length < 10) {
      throw new HttpError(400, 'Provide a reason of at least 10 characters so the decision is explainable', 'REASON_REQUIRED');
    }

    if (order.totalPaise > config.hardPerTransactionCeilingPaise) {
      const authorization = this.saveAuthorization({
        id: id('auth'),
        orderId,
        amountPaise: order.totalPaise,
        reason: cleanReason,
        status: 'rejected',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + config.authorizationTtlMinutes * 60_000).toISOString(),
        used: false,
      });
      order.status = 'denied';
      order.updatedAt = new Date().toISOString();
      this.recordAudit({
        actor: 'governance_gateway',
        action: 'authorization.denied',
        status: 'denied',
        message: 'Transaction exceeds the hard per-transaction ceiling',
        orderId,
        metadata: { totalPaise: order.totalPaise, ceilingPaise: config.hardPerTransactionCeilingPaise },
      });
      return {
        status: 'denied',
        message: 'This purchase exceeds the hard per-transaction ceiling and cannot be automated.',
        order: clone(order),
        authorization: clone(authorization),
      };
    }

    if (order.totalPaise > config.autonomousStepUpThresholdPaise) {
      const authorization = this.saveAuthorization({
        id: id('auth'),
        orderId,
        amountPaise: order.totalPaise,
        reason: cleanReason,
        status: 'pending',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + config.authorizationTtlMinutes * 60_000).toISOString(),
        used: false,
      });
      order.status = 'awaiting_approval';
      order.updatedAt = new Date().toISOString();
      this.recordAudit({
        actor: 'governance_gateway',
        action: 'authorization.step_up_requested',
        status: 'pending',
        message: 'Human approval is required above the autonomous threshold',
        orderId,
        metadata: { totalPaise: order.totalPaise, thresholdPaise: config.autonomousStepUpThresholdPaise },
      });
      return {
        status: 'needs_human_confirmation',
        message: 'This purchase needs a human supervisor before a payment link can be created.',
        order: clone(order),
        authorization: clone(authorization),
      };
    }

    const authorization = this.saveAuthorization({
      id: id('auth'),
      orderId,
      amountPaise: order.totalPaise,
      reason: cleanReason,
      status: 'approved',
      token: id('authz'),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + config.authorizationTtlMinutes * 60_000).toISOString(),
      used: false,
    });
    order.status = 'authorized';
    order.authorizationRef = authorization.token;
    order.updatedAt = new Date().toISOString();
    this.recordAudit({
      actor: 'governance_gateway',
      action: 'authorization.approved',
      status: 'success',
      message: 'Autonomous policy checks passed; a single-use authorization was issued',
      orderId,
      metadata: { totalPaise: order.totalPaise, authorizationId: authorization.id },
    });
    return {
      status: 'approved',
      message: 'Authorized within policy. The token is single-use and expires in 30 minutes.',
      order: clone(order),
      authorization: clone(authorization),
    };
  }

  approveAuthorization(orderId: string, reason: string): AuthorizationResult {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    if (order.status !== 'awaiting_approval') {
      throw new HttpError(409, 'This order is not waiting for human approval', 'INVALID_STATE');
    }
    const authorization = [...this.authorizations.values()].find(
      (entry) => entry.orderId === orderId && entry.status === 'pending',
    );
    if (!authorization) throw new HttpError(409, 'No pending authorization was found', 'INVALID_STATE');
    const cleanReason = reason?.trim() || '';
    if (cleanReason.length < 5) {
      throw new HttpError(400, 'Add a short supervisor reason', 'REASON_REQUIRED');
    }
    authorization.status = 'approved';
    authorization.token = id('authz');
    authorization.expiresAt = new Date(Date.now() + config.authorizationTtlMinutes * 60_000).toISOString();
    order.status = 'authorized';
    order.authorizationRef = authorization.token;
    order.updatedAt = new Date().toISOString();
    this.recordAudit({
      actor: 'human_supervisor',
      action: 'authorization.approved',
      status: 'success',
      message: `Human supervisor approved the step-up request: ${cleanReason}`,
      orderId,
      metadata: { authorizationId: authorization.id, reason: cleanReason },
    });
    return {
      status: 'approved',
      message: 'Human approval recorded. A single-use token is now available.',
      order: clone(order),
      authorization: clone(authorization),
    };
  }

  rejectAuthorization(orderId: string, reason: string): Order {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    if (order.status !== 'awaiting_approval') {
      throw new HttpError(409, 'This order is not waiting for human approval', 'INVALID_STATE');
    }
    const authorization = [...this.authorizations.values()].find(
      (entry) => entry.orderId === orderId && entry.status === 'pending',
    );
    if (authorization) authorization.status = 'rejected';
    order.status = 'denied';
    order.updatedAt = new Date().toISOString();
    this.recordAudit({
      actor: 'human_supervisor',
      action: 'authorization.rejected',
      status: 'denied',
      message: reason?.trim() || 'Human supervisor rejected the step-up request',
      orderId,
      metadata: { authorizationId: authorization?.id },
    });
    return clone(order);
  }

  createPaymentLink(orderId: string, authorizationRef: string): PaymentLinkResult {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    const authorization = [...this.authorizations.values()].find((entry) => entry.token === authorizationRef);
    if (!authorization || authorization.orderId !== orderId) {
      throw new HttpError(403, 'A valid authorization reference is required', 'AUTHORIZATION_REQUIRED');
    }
    if (authorization.status !== 'approved' || authorization.used) {
      throw new HttpError(409, 'This authorization has already been used or rejected', 'AUTHORIZATION_USED');
    }
    if (new Date(authorization.expiresAt) <= new Date()) {
      authorization.status = 'expired';
      throw new HttpError(410, 'This authorization has expired; request a new one', 'AUTHORIZATION_EXPIRED');
    }
    if (order.status !== 'authorized' || order.totalPaise !== authorization.amountPaise) {
      throw new HttpError(409, 'The order state or amount does not match the authorization', 'AUTHORIZATION_MISMATCH');
    }

    authorization.status = 'consumed';
    authorization.used = true;
    order.status = 'payment_link_created';
    order.paymentLinkId = id('rzp_test');
    order.paymentLinkExpiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
    order.updatedAt = new Date().toISOString();
    this.recordAudit({
      actor: 'payment_agent',
      action: 'payment_link.created',
      status: 'success',
      message: 'Single-use authorization consumed; simulated Razorpay test link created',
      orderId,
      metadata: { paymentLinkId: order.paymentLinkId, amountPaise: order.totalPaise },
    });
    return {
      order: clone(order),
      paymentLinkId: order.paymentLinkId,
      paymentUrl: `/api/payments/test-checkout?orderId=${encodeURIComponent(orderId)}`,
      authorizationRef,
      message: 'Test payment link created. No real money or external API was used.',
    };
  }

  simulatePayment(orderId: string, outcome: 'success' | 'failure'): Order {
    const order = this.orders.get(orderId);
    if (!order) throw new HttpError(404, `Order "${orderId}" was not found`, 'NOT_FOUND');
    if (order.status !== 'payment_link_created') {
      throw new HttpError(409, 'Create a test payment link before simulating a payment', 'INVALID_STATE');
    }
    const now = new Date().toISOString();
    if (outcome === 'failure') {
      order.status = 'failed';
      order.failureReason = 'Simulated bank timeout; no funds were captured.';
      order.updatedAt = now;
      this.recordAudit({
        actor: 'payment_agent',
        action: 'payment.failed',
        status: 'failed',
        message: order.failureReason,
        orderId,
        metadata: { canRetry: true, simulation: true },
      });
      return clone(order);
    }

    order.status = 'paid';
    order.paymentId = id('pay_test');
    order.updatedAt = now;
    for (const line of order.lines) {
      const item = this.catalog.find((candidate) => candidate.id === line.itemId);
      if (item) item.stock = Math.max(0, item.stock - line.quantity);
    }
    this.recordAudit({
      actor: 'payment_agent',
      action: 'payment.captured',
      status: 'success',
      message: `Simulated payment captured for ₹${(order.totalPaise / 100).toLocaleString('en-IN')}`,
      orderId,
      metadata: { paymentId: order.paymentId, amountPaise: order.totalPaise, testMode: true },
    });
    return clone(order);
  }

  getAuthorization(orderId: string): Authorization | undefined {
    const authorization = [...this.authorizations.values()]
      .filter((entry) => entry.orderId === orderId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return authorization ? clone(authorization) : undefined;
  }

  getAudit(orderId?: string): AuditEntry[] {
    return this.audit
      .filter((entry) => !orderId || entry.orderId === orderId)
      .map(clone);
  }

  verifyAuditChain(): { valid: boolean; entries: number; brokenAt?: number } {
    let previousHash = 'GENESIS';
    for (let index = 0; index < this.audit.length; index += 1) {
      const entry = this.audit[index];
      const { hash, ...withoutHash } = entry;
      if (entry.sequence !== index + 1 || entry.previousHash !== previousHash || hashEntry(withoutHash) !== hash) {
        return { valid: false, entries: this.audit.length, brokenAt: entry.sequence };
      }
      previousHash = hash;
    }
    return { valid: true, entries: this.audit.length };
  }

  getStats(): {
    catalogCount: number;
    orderCount: number;
    paidOrderCount: number;
    revenuePaise: number;
    awaitingApprovalCount: number;
    auditEntries: number;
  } {
    const orders = [...this.orders.values()];
    const paid = orders.filter((order) => order.status === 'paid');
    return {
      catalogCount: this.catalog.length,
      orderCount: orders.length,
      paidOrderCount: paid.length,
      revenuePaise: paid.reduce((total, order) => total + order.totalPaise, 0),
      awaitingApprovalCount: orders.filter((order) => order.status === 'awaiting_approval').length,
      auditEntries: this.audit.length,
    };
  }

  private saveAuthorization(authorization: Authorization): Authorization {
    this.authorizations.set(authorization.id, authorization);
    return authorization;
  }

  private recordAudit(input: AuditInput): void {
    const previousHash = this.audit.at(-1)?.hash || 'GENESIS';
    const entry: AuditEntryWithoutHash = {
      id: id('audit'),
      sequence: this.audit.length + 1,
      timestamp: new Date().toISOString(),
      orderId: input.orderId || null,
      actor: input.actor,
      action: input.action,
      status: input.status,
      message: input.message,
      metadata: input.metadata || {},
      previousHash,
    };
    this.audit.push({ ...entry, hash: hashEntry(entry) });
  }
}

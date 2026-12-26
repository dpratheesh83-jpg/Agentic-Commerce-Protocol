import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { handleAgentChat } from './agent.js';
import { config } from './config.js';
import { HttpError, errorMessage } from './errors.js';
import { handleMcpMessage, MCP_TOOLS, executeMcpTool } from './mcp.js';
import type { CommerceStore } from './store.js';
import {
  approvalSchema,
  authorizationSchema,
  chatSchema,
  orderSchema,
  paymentLinkSchema,
  simulatePaymentSchema,
} from './validation.js';

type AsyncHandler = (req: Request, res: Response) => Promise<unknown>;

function asyncRoute(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

export function createApp(store: CommerceStore): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // The demo is intentionally open to local and preview origins. Production
  // deployments should replace this with an explicit origin allowlist.
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'Acme Agentic Commerce',
        version: '1.0.0',
        storage: 'in-memory demo',
        payments: 'simulated test mode',
        ...store.getStats(),
      },
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      success: true,
      data: {
        currency: 'INR',
        taxRatePercent: config.taxRate * 100,
        autonomousStepUpThresholdPaise: config.autonomousStepUpThresholdPaise,
        hardPerTransactionCeilingPaise: config.hardPerTransactionCeilingPaise,
        authorizationTtlMinutes: config.authorizationTtlMinutes,
        testMode: true,
      },
    });
  });

  app.get('/api/catalog', (req, res) => {
    const maxPrice = req.query.maxPrice;
    const maxPricePaise = maxPrice === undefined ? undefined : Math.round(Number(maxPrice) * 100);
    if (maxPricePaise !== undefined && (!Number.isFinite(maxPricePaise) || maxPricePaise < 0)) {
      throw new HttpError(400, 'maxPrice must be a non-negative number', 'INVALID_FILTER');
    }
    const items = store.listItems({
      query: typeof req.query.query === 'string' ? req.query.query : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      platform: typeof req.query.platform === 'string' ? req.query.platform : undefined,
      maxPricePaise,
    });
    res.json({ success: true, data: { items, count: items.length } });
  });

  app.get('/api/catalog/:id', (req, res) => {
    res.json({ success: true, data: store.getItem(req.params.id) });
  });

  app.get('/api/stats', (_req, res) => {
    res.json({ success: true, data: store.getStats() });
  });

  app.post('/api/a2a/chat', asyncRoute(async (req, res) => {
    const { message } = chatSchema.parse(req.body);
    res.json({ success: true, data: handleAgentChat(message, store) });
  }));

  const createOrder = asyncRoute(async (req, res) => {
    const input = orderSchema.parse(req.body);
    const order = store.createOrder(input);
    let authorization;
    if (input.reason) authorization = store.requestAuthorization(order.id, input.reason);
    res.status(201).json({ success: true, data: { order, authorization } });
  });
  app.post('/api/orders', createOrder);
  app.post('/api/a2a/checkout', createOrder);

  app.get('/api/orders', (_req, res) => {
    res.json({ success: true, data: store.listOrders() });
  });

  app.get('/api/orders/:id', (req, res) => {
    const orderId = req.params.id;
    res.json({
      success: true,
      data: {
        order: store.getOrder(orderId),
        authorization: store.getAuthorization(orderId) || null,
        audit: store.getAudit(orderId),
      },
    });
  });

  app.post('/api/orders/:id/authorize', asyncRoute(async (req, res) => {
    const { reason } = authorizationSchema.parse(req.body);
    const result = store.requestAuthorization(req.params.id, reason);
    res.json({ success: true, data: result });
  }));

  app.post('/api/orders/:id/approve', asyncRoute(async (req, res) => {
    const { reason } = approvalSchema.parse(req.body);
    const result = store.approveAuthorization(req.params.id, reason);
    res.json({ success: true, data: result });
  }));

  app.post('/api/orders/:id/reject', asyncRoute(async (req, res) => {
    const { reason } = approvalSchema.parse(req.body);
    const order = store.rejectAuthorization(req.params.id, reason);
    res.json({ success: true, data: order });
  }));

  app.post('/api/payments/link', asyncRoute(async (req, res) => {
    const input = paymentLinkSchema.parse(req.body);
    const result = store.createPaymentLink(input.orderId, input.authorizationRef);
    res.status(201).json({ success: true, data: result });
  }));

  app.post('/api/payments/simulate', asyncRoute(async (req, res) => {
    const input = simulatePaymentSchema.parse(req.body);
    const order = store.simulatePayment(input.orderId, input.outcome);
    res.json({ success: true, data: order });
  }));

  app.get('/api/payments/test-checkout', (req, res) => {
    const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : '';
    res.json({
      success: true,
      data: {
        message: 'This is a simulated Razorpay test checkout. Use the Orders tab to simulate a result.',
        order: store.getOrder(orderId),
      },
    });
  });

  app.get('/api/audit', (_req, res) => {
    res.json({ success: true, data: { entries: store.getAudit(), verification: store.verifyAuditChain() } });
  });

  app.get('/api/audit/verify', (_req, res) => {
    res.json({ success: true, data: store.verifyAuditChain() });
  });

  app.get('/api/mcp/tools', (_req, res) => {
    res.json({ success: true, data: { protocol: 'mcp-jsonrpc-2.0', tools: MCP_TOOLS } });
  });

  app.post('/api/mcp/call', asyncRoute(async (req, res) => {
    const name = req.body?.name;
    if (typeof name !== 'string' || !name) throw new HttpError(400, 'Tool name is required', 'INVALID_TOOL_NAME');
    const data = await executeMcpTool(name, (req.body?.arguments || {}) as Record<string, unknown>, store);
    res.json({ success: true, data });
  }));

  app.post('/api/mcp/jsonrpc', asyncRoute(async (req, res) => {
    const response = await handleMcpMessage(req.body, store);
    res.json(response);
  }));

  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'API route not found' } });
  });

  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: error.issues[0]?.message || 'Invalid request' },
      });
    }
    if (error instanceof HttpError) {
      return res.status(error.status).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    if (error instanceof SyntaxError) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    }
    console.error('[api]', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: errorMessage(error) },
    });
  });

  return app;
}

import { HttpError } from './errors.js';
import type { CommerceStore } from './store.js';
import type { CartItemInput } from './types.js';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'search_catalog',
    description: 'Search the normalized merchant catalog by text, category, or platform.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        category: { type: 'string' },
        platform: { type: 'string' },
        limit: { type: 'number', minimum: 1, maximum: 50 },
      },
    },
  },
  {
    name: 'create_order',
    description: 'Create a pending order from catalog item IDs and quantities.',
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            required: ['itemId', 'quantity'],
            properties: { itemId: { type: 'string' }, quantity: { type: 'number' } },
          },
        },
      },
    },
  },
  {
    name: 'request_preauthorization',
    description: 'Request a policy decision for an existing order.',
    inputSchema: {
      type: 'object',
      required: ['orderId', 'reason'],
      properties: { orderId: { type: 'string' }, reason: { type: 'string' } },
    },
  },
  {
    name: 'create_payment_link',
    description: 'Consume a valid single-use authorization and create a simulated test link.',
    inputSchema: {
      type: 'object',
      required: ['orderId', 'authorizationRef'],
      properties: { orderId: { type: 'string' }, authorizationRef: { type: 'string' } },
    },
  },
  {
    name: 'get_audit_trail',
    description: 'Read the hash-chained audit trail, optionally filtered by order.',
    inputSchema: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
    },
  },
];

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `${field} is required`, 'INVALID_TOOL_ARGUMENTS');
  }
  return value.trim();
}

export async function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  store: CommerceStore,
): Promise<unknown> {
  switch (name) {
    case 'search_catalog': {
      const limit = typeof args.limit === 'number' ? Math.max(1, Math.min(50, Math.floor(args.limit))) : 20;
      const items = store
        .listItems({
          query: typeof args.query === 'string' ? args.query : undefined,
          category: typeof args.category === 'string' ? args.category : undefined,
          platform: typeof args.platform === 'string' ? args.platform : undefined,
        })
        .slice(0, limit);
      return { items, count: items.length };
    }
    case 'create_order': {
      if (!Array.isArray(args.items)) throw new HttpError(400, 'items is required', 'INVALID_TOOL_ARGUMENTS');
      const items = args.items as CartItemInput[];
      return store.createOrder({ items, userId: typeof args.userId === 'string' ? args.userId : undefined });
    }
    case 'request_preauthorization':
      return store.requestAuthorization(text(args.orderId, 'orderId'), text(args.reason, 'reason'));
    case 'create_payment_link':
      return store.createPaymentLink(text(args.orderId, 'orderId'), text(args.authorizationRef, 'authorizationRef'));
    case 'get_audit_trail': {
      const orderId = typeof args.orderId === 'string' ? args.orderId : undefined;
      return { entries: store.getAudit(orderId), verification: store.verifyAuditChain() };
    }
    default:
      throw new HttpError(404, `Unknown MCP tool "${name}"`, 'UNKNOWN_TOOL');
  }
}

interface JsonRpcMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

/** A small JSON-RPC 2.0/MCP-compatible HTTP adapter for local clients. */
export async function handleMcpMessage(message: JsonRpcMessage, store: CommerceStore): Promise<Record<string, unknown>> {
  if (!message || typeof message !== 'object') {
    return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } };
  }
  const id = message.id ?? null;
  if (message.jsonrpc !== '2.0' || !message.method) {
    return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid JSON-RPC request' } };
  }

  try {
    let result: unknown;
    switch (message.method) {
      case 'initialize':
        result = {
          protocolVersion: '2024-11-05',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'acme-agentic-commerce', version: '1.0.0' },
        };
        break;
      case 'ping':
        result = {};
        break;
      case 'tools/list':
        result = { tools: MCP_TOOLS };
        break;
      case 'tools/call': {
        const name = text(message.params?.name, 'name');
        const args = (message.params?.arguments || {}) as Record<string, unknown>;
        try {
          const data = await executeMcpTool(name, args, store);
          result = {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
            structuredContent: data,
            isError: false,
          };
        } catch (error) {
          result = {
            content: [{ type: 'text', text: error instanceof Error ? error.message : 'Tool call failed' }],
            isError: true,
          };
        }
        break;
      }
      case 'notifications/initialized':
        result = {};
        break;
      default:
        return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${message.method}` } };
    }
    return { jsonrpc: '2.0', id, result };
  } catch (error) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32602, message: error instanceof Error ? error.message : 'Invalid params' },
    };
  }
}

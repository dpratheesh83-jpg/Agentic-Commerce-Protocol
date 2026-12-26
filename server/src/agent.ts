import type { CatalogItem, Order } from './types.js';
import type { CommerceStore } from './store.js';

export interface AgentTraceStep {
  agent: 'ShopperAgent' | 'CatalogAgent' | 'PaymentAgent';
  message: string;
}

export interface AgentChatResult {
  reply: string;
  items: CatalogItem[];
  trace: AgentTraceStep[];
  recentOrders: Order[];
}

const catalogKeywords: Record<string, string> = {
  headphone: 'headphones',
  headphones: 'headphones',
  audio: 'audio',
  coffee: 'coffee',
  biryani: 'biryani',
  chai: 'chai',
  tea: 'chai',
  desk: 'desk',
  workshop: 'workshop',
  consult: 'consult',
  camera: 'camera',
  lighting: 'lighting',
  fitness: 'fitness',
};

/**
 * A deterministic stand-in for an LLM agent. It keeps the demo offline and
 * makes every tool invocation visible in the returned A2A-style trace.
 */
export function handleAgentChat(message: string, store: CommerceStore): AgentChatResult {
  const input = message.trim();
  const normalized = input.toLowerCase();
  const trace: AgentTraceStep[] = [
    { agent: 'ShopperAgent', message: `Received shopper intent: ${input}` },
  ];

  if (/policy|governance|limit|approval|safe/.test(normalized)) {
    trace.push({ agent: 'PaymentAgent', message: 'Explained the governance thresholds and approval states' });
    return {
      reply:
        'Every purchase is checked before payment. Orders up to ₹35,000 can receive an autonomous authorization; higher-value orders need a human supervisor. Nothing above ₹50,000 can be authorized, and every decision is added to the audit trail.',
      items: [],
      trace,
      recentOrders: [],
    };
  }

  if (/track|my order|orders|status/.test(normalized)) {
    const recentOrders = store.listOrders().slice(0, 3);
    trace.push({ agent: 'PaymentAgent', message: `Looked up ${recentOrders.length} recent order(s)` });
    return {
      reply: recentOrders.length
        ? `I found ${recentOrders.length} recent order${recentOrders.length === 1 ? '' : 's'}. Open the Orders tab to inspect authorization and payment details.`
        : 'You do not have any orders yet. Try “show me headphones” and add something to your cart.',
      items: [],
      trace,
      recentOrders,
    };
  }

  const keyword = Object.entries(catalogKeywords).find(([word]) => normalized.includes(word))?.[1];
  const budgetMatch = normalized.match(/(?:under|below|less than|max|maximum)\s*₹?\s*([0-9][0-9,]*)/);
  const budget = budgetMatch ? Number(budgetMatch[1].replaceAll(',', '')) * 100 : undefined;
  const query = keyword || (budget ? undefined : input.length > 3 ? input : undefined);
  let items = store.listItems({ query, maxPricePaise: budget }).slice(0, 3);
  if (items.length === 0 && !keyword && !budget) {
    items = store.listItems().slice(0, 3);
  }
  trace.push({
    agent: 'CatalogAgent',
    message: `Searched the universal catalog${budget ? ` with a ₹${(budget / 100).toLocaleString('en-IN')} budget` : ''}; found ${items.length} result(s)`,
  });

  const noun = items.length === 1 ? 'match' : 'matches';
  const reply = items.length
    ? `I found ${items.length} ${noun} for you. Add one to your cart, then create an order when you are ready — I will keep the payment behind the governance gate.`
    : budget
      ? `I could not find anything within that budget. Try increasing it slightly or browse the full catalog.`
      : 'I could not find that item. Try “headphones”, “biryani”, “workshop”, or ask me about payment policy.';

  return { reply, items, trace, recentOrders: [] };
}

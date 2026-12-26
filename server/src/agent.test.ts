import assert from 'node:assert/strict';
import test from 'node:test';
import { handleAgentChat } from './agent.js';
import { CommerceStore } from './store.js';

test('budget-only chat prompts search by price instead of the whole sentence', () => {
  const store = new CommerceStore();
  const result = handleAgentChat('Find something under ₹500', store);
  assert.ok(result.items.length > 0);
  assert.ok(result.items.every((item) => item.pricePaise <= 50_000));
});

test('policy prompts return an explanation and a payment-agent trace', () => {
  const store = new CommerceStore();
  const result = handleAgentChat('Explain payment policy', store);
  assert.match(result.reply, /human supervisor/i);
  assert.equal(result.items.length, 0);
  assert.equal(result.trace.at(-1)?.agent, 'PaymentAgent');
});

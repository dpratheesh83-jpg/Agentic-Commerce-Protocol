import assert from 'node:assert/strict';
import test from 'node:test';
import { CommerceStore } from './store.js';

const reason = 'Shopper reviewed the item and approved this demo purchase';

test('catalog search normalizes a natural language query', () => {
  const store = new CommerceStore();
  const result = store.listItems({ query: 'headphones' });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'audio-nova-pro');
});

test('low-value orders can be authorized once and paid in test mode', () => {
  const store = new CommerceStore();
  const order = store.createOrder({ items: [{ itemId: 'biryani-box', quantity: 2 }] });
  assert.equal(order.subtotalPaise, 69_800);
  assert.equal(order.taxPaise, 12_564);
  assert.equal(order.totalPaise, 82_364);

  const authorization = store.requestAuthorization(order.id, reason);
  assert.equal(authorization.status, 'approved');
  assert.ok(authorization.authorization.token);

  const link = store.createPaymentLink(order.id, authorization.authorization.token!);
  assert.match(link.paymentLinkId, /^rzp_test_/);
  assert.throws(() => store.createPaymentLink(order.id, authorization.authorization.token!), /already been used/);

  const paid = store.simulatePayment(order.id, 'success');
  assert.equal(paid.status, 'paid');
  assert.ok(paid.paymentId);
  assert.equal(store.verifyAuditChain().valid, true);
});

test('high-value orders require human step-up approval', () => {
  const store = new CommerceStore();
  const order = store.createOrder({ items: [{ itemId: 'studio-camera', quantity: 1 }] });
  const pending = store.requestAuthorization(order.id, reason);
  assert.equal(pending.status, 'needs_human_confirmation');
  assert.equal(pending.order.status, 'awaiting_approval');
  assert.throws(() => store.createPaymentLink(order.id, 'not-a-token'), /valid authorization/);

  const approved = store.approveAuthorization(order.id, 'Supervisor reviewed the creator kit');
  assert.equal(approved.status, 'approved');
  assert.equal(approved.order.status, 'authorized');
  assert.ok(approved.authorization.token);
});

test('orders above the hard ceiling are denied', () => {
  const store = new CommerceStore();
  const order = store.createOrder({ items: [{ itemId: 'studio-lighting', quantity: 1 }] });
  const result = store.requestAuthorization(order.id, reason);
  assert.equal(result.status, 'denied');
  assert.equal(result.order.status, 'denied');
  assert.equal(store.verifyAuditChain().valid, true);
});

test('payments cannot bypass the payment-link step', () => {
  const store = new CommerceStore();
  const order = store.createOrder({ items: [{ itemId: 'masala-chai', quantity: 1 }] });
  assert.throws(() => store.simulatePayment(order.id, 'success'), /Create a test payment link/);
});

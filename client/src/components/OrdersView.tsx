import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CreditCard,
  Package,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest, post } from '../api';
import type { AppConfig, AuthorizationResult, Order, OrderDetail } from '../types';
import { formatDate, formatMoney, statusLabel, titleCase } from '../utils';

interface OrdersViewProps {
  orders: Order[];
  selectedOrderId: string | null;
  config: AppConfig | null;
  onSelect: (orderId: string) => void;
  onChanged: () => Promise<void>;
  onBrowse: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function OrdersView({ orders, selectedOrderId, config, onSelect, onChanged, onBrowse, notify }: OrdersViewProps) {
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) || null;
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [reason, setReason] = useState('Shopper reviewed the item and approved this demo purchase');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!selectedOrderId) {
      setDetail(null);
      return () => { cancelled = true; };
    }
    setError(null);
    apiRequest<OrderDetail>(`/api/orders/${encodeURIComponent(selectedOrderId)}`)
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load order'); });
    return () => { cancelled = true; };
  }, [selectedOrderId, selectedOrder?.updatedAt]);

  useEffect(() => {
    if (!selectedOrder) return;
    setReason(selectedOrder.status === 'awaiting_approval'
      ? 'Supervisor reviewed the order and approved this step-up request'
      : 'Shopper reviewed the item and approved this demo purchase');
  }, [selectedOrderId, selectedOrder?.status]);

  const run = async <T,>(action: () => Promise<T>, successMessage: string): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      await onChanged();
      notify(successMessage, 'success');
      return result;
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : 'The order could not be updated';
      setError(message);
      notify(message, 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await onChanged();
    } catch (reason: unknown) {
      notify(reason instanceof Error ? reason.message : 'Could not refresh orders', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const authorize = () => selectedOrder && void run(
    () => post<AuthorizationResult>(`/api/orders/${encodeURIComponent(selectedOrder.id)}/authorize`, { reason }),
    'Authorization decision recorded',
  );
  const approve = () => selectedOrder && void run(
    () => post<AuthorizationResult>(`/api/orders/${encodeURIComponent(selectedOrder.id)}/approve`, { reason }),
    'Human approval recorded',
  );
  const reject = () => selectedOrder && void run(
    () => post<Order>(`/api/orders/${encodeURIComponent(selectedOrder.id)}/reject`, { reason }),
    'Step-up request rejected',
  );
  const createLink = () => selectedOrder && void run(
    () => post(`/api/payments/link`, {
      orderId: selectedOrder.id,
      authorizationRef: detail?.authorization?.token || selectedOrder.authorizationRef,
    }),
    'Simulated test payment link created',
  );
  const simulate = (outcome: 'success' | 'failure') => selectedOrder && void run(
    () => post<Order>('/api/payments/simulate', { orderId: selectedOrder.id, outcome }),
    outcome === 'success' ? 'Test payment captured' : 'Test failure recorded',
  );

  return (
    <section className="view orders-view">
      <div className="view-heading">
        <div><p className="eyebrow">Order lifecycle</p><h1>Every step, accountable.</h1><p className="muted">Inspect authorization, payment state, and the audit trail in one place.</p></div>
        <button className="button button-secondary" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'spin' : ''} /> Refresh</button>
      </div>

      {orders.length === 0 ? (
        <div className="empty-state large"><Package size={32} /><h3>No orders yet</h3><p>Add something to your cart and create the first governed order.</p><button className="button button-primary" onClick={onBrowse}>Browse catalog <ArrowRight size={16} /></button></div>
      ) : (
        <div className="orders-layout">
          <div className="order-list-panel">
            <div className="panel-label">Recent orders <span>{orders.length}</span></div>
            {orders.map((order) => (
              <button className={`order-list-item ${selectedOrderId === order.id ? 'selected' : ''}`} key={order.id} onClick={() => onSelect(order.id)}>
                <span className={`order-emoji ${order.status === 'paid' ? 'paid' : ''}`}>{order.lines[0]?.emoji || '🛍️'}</span>
                <span className="order-list-info"><strong>{order.orderNumber}</strong><small>{formatDate(order.createdAt)}</small></span>
                <span className="order-list-end"><strong>{formatMoney(order.totalPaise)}</strong><span className={`status-pill status-${order.status}`}>{statusLabel(order.status)}</span></span>
              </button>
            ))}
          </div>

          {selectedOrder ? (
            <div className="order-detail-panel">
              <div className="order-detail-header">
                <div><p className="eyebrow">{selectedOrder.orderNumber}</p><h2>{statusLabel(selectedOrder.status)}</h2><span className="muted">Placed {formatDate(selectedOrder.createdAt)}</span></div>
                <span className={`status-pill large status-${selectedOrder.status}`}>{selectedOrder.status.replaceAll('_', ' ')}</span>
              </div>

              {error && <div className="inline-alert error"><AlertTriangle size={16} /><span>{error}</span></div>}
              {selectedOrder.status === 'denied' && <div className="inline-alert warning"><ShieldCheck size={16} /><span>This order was stopped by policy. No payment link can be created.</span></div>}
              {selectedOrder.status === 'failed' && <div className="inline-alert warning"><AlertTriangle size={16} /><span>{selectedOrder.failureReason || 'The simulated payment failed.'}</span></div>}
              {selectedOrder.status === 'paid' && <div className="inline-alert success"><CheckCircle2 size={16} /><span>Test payment captured. This order is settled in the local demo ledger.</span></div>}

              <div className="order-lines">
                {selectedOrder.lines.map((line) => (
                  <div className="order-line" key={line.itemId}><span className="mini-art">{line.emoji}</span><div><strong>{line.name}</strong><small>Qty {line.quantity} × {formatMoney(line.unitPricePaise)}</small></div><strong>{formatMoney(line.lineTotalPaise)}</strong></div>
                ))}
              </div>
              <div className="order-totals"><div><span>Subtotal</span><span>{formatMoney(selectedOrder.subtotalPaise)}</span></div><div><span>Tax</span><span>{formatMoney(selectedOrder.taxPaise)}</span></div><div className="summary-total"><span>Total</span><strong>{formatMoney(selectedOrder.totalPaise)}</strong></div></div>

              <div className="authorization-card">
                <div className="section-title"><ShieldCheck size={17} /><strong>Governance decision</strong></div>
                {detail?.authorization ? (
                  <><div className="authorization-meta"><span className={`status-pill status-${detail.authorization.status === 'approved' ? 'authorized' : detail.authorization.status}`}>{titleCase(detail.authorization.status)}</span><span>{formatMoney(detail.authorization.amountPaise)}</span></div><p>{detail.authorization.reason}</p><small>{detail.authorization.token ? 'Single-use token issued · expires ' + formatDate(detail.authorization.expiresAt) : 'No payment token has been issued.'}</small></>
                ) : <p className="muted">Request an authorization to start the governance flow.</p>}
              </div>

              {(selectedOrder.status === 'pending' || selectedOrder.status === 'awaiting_approval') && (
                <div className="order-actions">
                  <label>Decision reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} /></label>
                  {selectedOrder.status === 'pending' && <button className="button button-primary button-full" disabled={busy || reason.trim().length < 10} onClick={authorize}>Request authorization <ArrowRight size={16} /></button>}
                  {selectedOrder.status === 'awaiting_approval' && <div className="button-row"><button className="button button-primary" disabled={busy || reason.trim().length < 5} onClick={approve}><CheckCircle2 size={16} /> Approve as human</button><button className="button button-danger" disabled={busy} onClick={reject}><XCircle size={16} /> Reject</button></div>}
                </div>
              )}

              {selectedOrder.status === 'authorized' && <div className="order-actions"><div className="inline-alert success"><CheckCircle2 size={16} /><span>Authorization is valid. Consume it once to create the test link.</span></div><button className="button button-primary button-full" disabled={busy || !(detail?.authorization?.token || selectedOrder.authorizationRef)} onClick={createLink}><CreditCard size={17} /> Create test payment link</button></div>}
              {selectedOrder.status === 'payment_link_created' && <div className="order-actions"><div className="payment-link-box"><CreditCard size={19} /><div><strong>{selectedOrder.paymentLinkId}</strong><span>Simulated Razorpay test link · no real charge</span></div></div><div className="button-row"><button className="button button-primary" disabled={busy} onClick={() => simulate('success')}><CheckCircle2 size={16} /> Simulate success</button><button className="button button-secondary" disabled={busy} onClick={() => simulate('failure')}><AlertTriangle size={16} /> Simulate failure</button></div></div>}
              {selectedOrder.status === 'paid' && <div className="payment-receipt"><CheckCircle2 size={22} /><div><strong>Payment receipt</strong><span>{selectedOrder.paymentId}</span></div><strong>{formatMoney(selectedOrder.totalPaise)}</strong></div>}

              <div className="order-audit">
                <div className="section-title"><Clock3 size={17} /><strong>Order audit trail</strong><span>{detail?.audit.length || 0} events</span></div>
                {detail?.audit.length ? detail.audit.map((entry) => <div className="audit-line" key={entry.id}><span className={`audit-dot ${entry.status}`} /><div><strong>{entry.action}</strong><p>{entry.message}</p><small>{formatDate(entry.timestamp)} · {entry.actor}</small></div></div>) : <p className="muted">Loading audit events…</p>}
              </div>
              <p className="order-policy-note">Autonomous limit: {config ? formatMoney(config.autonomousStepUpThresholdPaise) : '—'} · Hard ceiling: {config ? formatMoney(config.hardPerTransactionCeilingPaise) : '—'}</p>
            </div>
          ) : <div className="empty-state"><Package size={28} /><h3>Select an order</h3><p>Choose an order from the list to inspect its lifecycle.</p></div>}
        </div>
      )}
    </section>
  );
}

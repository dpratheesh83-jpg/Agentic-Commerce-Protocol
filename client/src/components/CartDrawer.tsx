import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import type { AppConfig, CartLine } from '../types';
import { formatMoney } from '../utils';

interface CartDrawerProps {
  lines: CartLine[];
  config: AppConfig | null;
  busy: boolean;
  onClose: () => void;
  onQuantity: (itemId: string, quantity: number) => void;
  onCheckout: () => void;
}

export function CartDrawer({ lines, config, busy, onClose, onQuantity, onCheckout }: CartDrawerProps) {
  const subtotal = lines.reduce((total, line) => total + line.item.pricePaise * line.quantity, 0);
  const taxRate = (config?.taxRatePercent ?? 18) / 100;
  const tax = Math.round(subtotal * taxRate);

  return (
    <div className="drawer-layer">
      <button className="drawer-backdrop" onClick={onClose} aria-label="Close cart" />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping cart">
        <div className="drawer-header">
          <div><p className="eyebrow">Your cart</p><h2>Ready when you are.</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close cart"><X size={20} /></button>
        </div>
        <div className="drawer-content">
          {lines.length === 0 ? (
            <div className="empty-state compact"><ShoppingBag size={28} /><h3>Your cart is empty</h3><p>Add an item from the catalog or ask the assistant for a recommendation.</p></div>
          ) : (
            <div className="cart-lines">
              {lines.map((line) => (
                <div className="cart-line" key={line.item.id}>
                  <span className={`mini-art ${line.item.accent}`}>{line.item.emoji}</span>
                  <div className="cart-line-info"><strong>{line.item.name}</strong><span>{formatMoney(line.item.pricePaise)} each</span>
                    <div className="quantity-control">
                      <button onClick={() => onQuantity(line.item.id, line.quantity - 1)} aria-label={`Decrease ${line.item.name} quantity`}><Minus size={13} /></button>
                      <span>{line.quantity}</span>
                      <button onClick={() => onQuantity(line.item.id, line.quantity + 1)} aria-label={`Increase ${line.item.name} quantity`}><Plus size={13} /></button>
                    </div>
                  </div>
                  <strong className="cart-line-total">{formatMoney(line.item.pricePaise * line.quantity)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="drawer-summary">
          <div><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>
          <div><span>Estimated tax</span><strong>{formatMoney(tax)}</strong></div>
          <div className="summary-total"><span>Total</span><strong>{formatMoney(subtotal + tax)}</strong></div>
          <button className="button button-primary button-full" disabled={lines.length === 0 || busy} onClick={onCheckout}>
            {busy ? 'Creating order…' : 'Create order'} {!busy && <ArrowRight size={17} />}
          </button>
          <p className="summary-note"><ShieldCheck size={14} /> You will review policy authorization before any test payment link is created.</p>
        </div>
      </aside>
    </div>
  );
}

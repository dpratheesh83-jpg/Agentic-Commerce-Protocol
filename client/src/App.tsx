import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardList,
  Menu,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest, post } from './api';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { GovernanceView } from './components/GovernanceView';
import { OrdersView } from './components/OrdersView';
import { ShopperAssistant } from './components/ShopperAssistant';
import type { AppConfig, AuditEntry, AuditResponse, CartLine, CatalogItem, Order, Stats } from './types';

type Section = 'shopper' | 'catalog' | 'orders' | 'governance';

interface ToastMessage {
  message: string;
  tone: 'success' | 'error';
}

const navigation = [
  { id: 'shopper' as Section, label: 'Shopper', icon: Bot },
  { id: 'catalog' as Section, label: 'Catalog', icon: Package },
  { id: 'orders' as Section, label: 'Orders', icon: ClipboardList },
  { id: 'governance' as Section, label: 'Governance', icon: ShieldCheck },
];

const sectionLabels: Record<Section, string> = {
  shopper: 'Shopper assistant',
  catalog: 'Universal catalog',
  orders: 'Order lifecycle',
  governance: 'Governance & audit',
};

export function App() {
  const [section, setSection] = useState<Section>('shopper');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [verification, setVerification] = useState<{ valid: boolean; entries: number; brokenAt?: number }>({ valid: true, entries: 0 });
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 4500);
  };

  const refreshCatalog = async () => {
    const data = await apiRequest<{ items: CatalogItem[] }>('/api/catalog');
    setItems(data.items);
  };
  const refreshOrders = async () => {
    setOrders(await apiRequest<Order[]>('/api/orders'));
  };
  const refreshStats = async () => {
    setStats(await apiRequest<Stats>('/api/stats'));
  };
  const refreshConfig = async () => {
    setConfig(await apiRequest<AppConfig>('/api/config'));
  };
  const refreshAudit = async () => {
    const data = await apiRequest<AuditResponse>('/api/audit');
    setAudit(data.entries);
    setVerification(data.verification);
  };

  const refreshAfterChange = async () => {
    await Promise.all([refreshOrders(), refreshAudit(), refreshCatalog(), refreshStats()]);
  };

  const refreshAll = async () => {
    setLoading(true);
    try {
      await Promise.all([refreshCatalog(), refreshOrders(), refreshStats(), refreshConfig(), refreshAudit()]);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load the demo', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll();
  }, []);

  const navigate = (next: Section) => {
    setSection(next);
    setMobileNavOpen(false);
  };

  const addToCart = (item: CatalogItem) => {
    setCart((current) => {
      const existing = current.find((line) => line.item.id === item.id);
      if (existing) return current.map((line) => line.item.id === item.id ? { ...line, quantity: Math.min(line.quantity + 1, item.stock) } : line);
      return [...current, { item, quantity: 1 }];
    });
    notify(`${item.name} added to your cart`);
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    setCart((current) => {
      const line = current.find((entry) => entry.item.id === itemId);
      if (!line) return current;
      if (quantity <= 0) return current.filter((entry) => entry.item.id !== itemId);
      if (quantity > line.item.stock) {
        notify(`Only ${line.item.stock} units are available`, 'error');
        return current;
      }
      return current.map((entry) => entry.item.id === itemId ? { ...entry, quantity } : entry);
    });
  };

  const checkout = async () => {
    if (cart.length === 0 || checkoutBusy) return;
    setCheckoutBusy(true);
    try {
      const result = await post<{ order: Order }>('/api/orders', {
        items: cart.map((line) => ({ itemId: line.item.id, quantity: line.quantity })),
      });
      setSelectedOrderId(result.order.id);
      setCart([]);
      setCartOpen(false);
      setSection('orders');
      await refreshAfterChange();
      notify(`Order ${result.order.orderNumber} created`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not create the order', 'error');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const openOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    navigate('orders');
  };

  const cartCount = cart.reduce((total, line) => total + line.quantity, 0);

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="nav-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}>
        <div className="brand"><span className="brand-mark"><Sparkles size={20} /></span><div><strong>acme</strong><span>agent commerce</span></div><button className="sidebar-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navigation.map((item) => <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => navigate(item.id)}><item.icon size={18} /><span>{item.label}</span>{item.id === 'orders' && stats && stats.awaitingApprovalCount > 0 && <b>{stats.awaitingApprovalCount}</b>}</button>)}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-metrics"><div><span>Catalog</span><strong>{stats?.catalogCount ?? '—'}</strong></div><div><span>Orders</span><strong>{stats?.orderCount ?? '—'}</strong></div><div><span>Audit events</span><strong>{stats?.auditEntries ?? '—'}</strong></div></div>
        <div className="sidebar-policy"><ShieldCheck size={18} /><div><strong>Guardrails active</strong><span>Test payments only</span></div><i /></div>
        <div className="sidebar-footer">ACP / 1.0 <span>Local demo</span></div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-title"><button className="mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div><span>Workspace / {sectionLabels[section]}</span><strong>{sectionLabels[section]}</strong></div></div>
          <div className="topbar-actions"><span className="test-mode"><i /> Test mode</span><button className="topbar-cart" onClick={() => setCartOpen(true)}><ShoppingBag size={17} /><span>Cart</span><b>{cartCount}</b></button></div>
        </header>

        <main className="content">
          {section === 'shopper' && <ShopperAssistant config={config} cartCount={cartCount} onAdd={addToCart} onOpenCart={() => setCartOpen(true)} onOpenOrders={() => navigate('orders')} />}
          {section === 'catalog' && <CatalogView items={items} loading={loading} cartCount={cartCount} onAdd={addToCart} onOpenCart={() => setCartOpen(true)} />}
          {section === 'orders' && <OrdersView orders={orders} selectedOrderId={selectedOrderId} config={config} onSelect={setSelectedOrderId} onChanged={refreshAfterChange} onBrowse={() => navigate('catalog')} notify={notify} />}
          {section === 'governance' && <GovernanceView audit={audit} verification={verification} config={config} onRefresh={refreshAudit} onSelectOrder={openOrder} />}
        </main>
      </div>

      {cartOpen && <CartDrawer lines={cart} config={config} busy={checkoutBusy} onClose={() => setCartOpen(false)} onQuantity={updateQuantity} onCheckout={() => void checkout()} />}
      {toast && <div className={`toast ${toast.tone}`} role="status">{toast.tone === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}<span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
}

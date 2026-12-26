import { useMemo, useState } from 'react';
import { PackageOpen, Search, ShoppingBag, SlidersHorizontal, Star } from 'lucide-react';
import type { CatalogItem } from '../types';
import { formatMoney, platformLabel } from '../utils';

interface CatalogViewProps {
  items: CatalogItem[];
  loading: boolean;
  cartCount: number;
  onAdd: (item: CatalogItem) => void;
  onOpenCart: () => void;
}

export function CatalogView({ items, loading, cartCount, onAdd, onOpenCart }: CatalogViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [platform, setPlatform] = useState('all');
  const [maxPrice, setMaxPrice] = useState('');

  const categories = useMemo(() => [...new Set(items.map((item) => item.category))].sort(), [items]);
  const platforms = useMemo(() => [...new Set(items.map((item) => item.platform))].sort(), [items]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    const ceiling = maxPrice ? Number(maxPrice) * 100 : undefined;
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (platform !== 'all' && item.platform !== platform) return false;
      if (ceiling !== undefined && item.pricePaise > ceiling) return false;
      if (!search) return true;
      return [item.name, item.description, item.merchant, ...item.tags]
        .join(' ')
        .toLowerCase()
        .includes(search);
    });
  }, [items, query, category, platform, maxPrice]);

  const clearFilters = () => {
    setQuery('');
    setCategory('all');
    setPlatform('all');
    setMaxPrice('');
  };

  return (
    <section className="view catalog-view">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Universal catalog</p>
          <h1>Find something your agent can buy.</h1>
          <p className="muted">One normalized catalog across merchants, channels, and product types.</p>
        </div>
        <button className="button button-secondary cart-button" onClick={onOpenCart}>
          <ShoppingBag size={17} /> Cart <span className="count-badge">{cartCount}</span>
        </button>
      </div>

      <div className="filter-panel">
        <label className="search-field">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products, merchants, or tags…"
            aria-label="Search catalog"
          />
        </label>
        <label className="select-field">
          <SlidersHorizontal size={16} />
          <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="select-field">
          <select value={platform} onChange={(event) => setPlatform(event.target.value)} aria-label="Filter by platform">
            <option value="all">All platforms</option>
            {platforms.map((value) => <option key={value} value={value}>{platformLabel(value)}</option>)}
          </select>
        </label>
        <label className="price-field">
          <span>Max ₹</span>
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
            placeholder="Any"
            aria-label="Maximum price in rupees"
          />
        </label>
        <button className="text-button" onClick={clearFilters}>Clear</button>
      </div>

      <div className="results-meta">
        <span>{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</span>
        <span className="muted">Prices include merchant metadata · tax calculated at checkout</span>
      </div>

      {loading ? (
        <div className="empty-state"><PackageOpen size={28} /><h3>Loading the catalog…</h3></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <PackageOpen size={28} />
          <h3>No matching items</h3>
          <p>Try a broader search or clear the filters.</p>
          <button className="button button-primary" onClick={clearFilters}>Clear filters</button>
        </div>
      ) : (
        <div className="product-grid">
          {filtered.map((item) => (
            <article className="product-card" key={item.id}>
              <div className={`product-art ${item.accent}`}>
                <span aria-hidden="true">{item.emoji}</span>
                <span className="platform-chip">{platformLabel(item.platform)}</span>
              </div>
              <div className="product-body">
                <div className="product-kicker">{item.category} <span>·</span> <Star size={13} fill="currentColor" /> {item.rating}</div>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                <div className="product-attributes">
                  {Object.entries(item.attributes).slice(0, 2).map(([key, value]) => (
                    <span key={key}>{key}: {value}</span>
                  ))}
                </div>
                <div className="product-footer">
                  <div>
                    <strong>{formatMoney(item.pricePaise)}</strong>
                    <small>{item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}</small>
                  </div>
                  <button
                    className="button button-primary button-small"
                    disabled={item.stock === 0}
                    onClick={() => onAdd(item)}
                  >
                    Add to cart
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

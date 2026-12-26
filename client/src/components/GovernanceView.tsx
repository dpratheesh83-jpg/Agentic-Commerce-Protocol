import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileClock,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AppConfig, AuditEntry } from '../types';
import { formatDate, formatMoney, titleCase } from '../utils';

interface GovernanceViewProps {
  audit: AuditEntry[];
  verification: { valid: boolean; entries: number; brokenAt?: number };
  config: AppConfig | null;
  onRefresh: () => Promise<void>;
  onSelectOrder: (orderId: string) => void;
}

export function GovernanceView({ audit, verification, config, onRefresh, onSelectOrder }: GovernanceViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    try { await onRefresh(); } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : 'Could not refresh audit data'); } finally { setRefreshing(false); }
  };

  return (
    <section className="view governance-view">
      <div className="view-heading">
        <div><p className="eyebrow">Trust layer</p><h1>Policy you can inspect.</h1><p className="muted">Autonomous actions are bounded, explainable, and recorded before money moves.</p></div>
        <button className="button button-secondary" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'spin' : ''} /> Refresh ledger</button>
      </div>

      {error && <div className="inline-alert error"><AlertTriangle size={16} />{error}</div>}
      <div className="policy-grid">
        <div className="policy-tile"><span className="policy-icon violet"><ShieldCheck size={21} /></span><p>Autonomous limit</p><strong>{config ? formatMoney(config.autonomousStepUpThresholdPaise) : '—'}</strong><small>Within this amount, policy can issue a token automatically.</small></div>
        <div className="policy-tile"><span className="policy-icon amber"><LockKeyhole size={21} /></span><p>Step-up approval</p><strong>Human review</strong><small>Above the autonomous limit, the agent must wait for a supervisor.</small></div>
        <div className="policy-tile"><span className="policy-icon rose"><XCircle size={21} /></span><p>Hard ceiling</p><strong>{config ? formatMoney(config.hardPerTransactionCeilingPaise) : '—'}</strong><small>No supervisor can override this absolute transaction ceiling.</small></div>
      </div>

      <div className="governance-layout">
        <section className="ledger-panel">
          <div className="panel-heading"><div><p className="eyebrow">Immutable audit ledger</p><h2>Decision trail</h2></div><span className={`verification-badge ${verification.valid ? 'valid' : 'invalid'}`}>{verification.valid ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{verification.valid ? 'Chain verified' : 'Chain broken'}</span></div>
          <div className="ledger-meta"><span>{verification.entries} hash-linked entries</span><span>Genesis → latest</span></div>
          <div className="ledger-list">
            {audit.length === 0 ? <div className="empty-state compact"><FileClock size={26} /><h3>No audit events</h3></div> : [...audit].reverse().map((entry) => (
              <div className="ledger-entry" key={entry.id}>
                <span className={`audit-dot ${entry.status}`} />
                <div className="ledger-entry-body"><div className="ledger-entry-title"><strong>{entry.action}</strong><span className={`status-pill status-${entry.status}`}>{entry.status}</span></div><p>{entry.message}</p><small>{formatDate(entry.timestamp)} · {entry.actor}{entry.orderId ? ` · ${entry.orderId}` : ''}</small>
                  {entry.orderId && <button className="text-button" onClick={() => onSelectOrder(entry.orderId!)}>Inspect order <ArrowRight size={13} /></button>}
                  <details className="hash-details"><summary>Hash <code>{entry.hash.slice(0, 12)}…</code></summary><div><span>Previous</span><code>{entry.previousHash}</code><span>Current</span><code>{entry.hash}</code></div></details>
                </div>
              </div>
            ))}
          </div>
        </section>

        <aside className="governance-side">
          <div className="verification-card"><span className="policy-icon green"><ShieldCheck size={22} /></span><h3>Tamper-evident by design</h3><p>Each entry includes the previous entry’s hash. The verification endpoint recomputes the entire chain.</p><div className="verification-number"><strong>{verification.entries}</strong><span>entries checked</span></div><button className="button button-secondary button-full" onClick={() => void refresh()}><RefreshCw size={15} /> Verify again</button></div>
          <div className="governance-note"><LockKeyhole size={17} /><div><strong>Append-only API</strong><p>There are no update or delete routes for audit events. Order state changes create new entries instead.</p></div></div>
          <div className="governance-note"><FileClock size={17} /><div><strong>Explainable decisions</strong><p>Every authorization stores its reason, amount, actor, timestamp, and policy outcome.</p></div></div>
        </aside>
      </div>
      <p className="muted governance-footnote">Showing {audit.length} local events · {titleCase(verification.valid ? 'valid' : 'invalid')} chain</p>
    </section>
  );
}

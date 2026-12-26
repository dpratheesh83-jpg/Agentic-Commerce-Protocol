import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  LockKeyhole,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import { post } from '../api';
import type { AppConfig, CatalogItem, ChatResult, ChatTrace } from '../types';
import { formatMoney } from '../utils';

interface ShopperAssistantProps {
  config: AppConfig | null;
  cartCount: number;
  onAdd: (item: CatalogItem) => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  result?: ChatResult;
  error?: boolean;
}

const quickPrompts = ['Show me headphones', 'Find something under ₹500', 'Explain payment policy', 'Track my orders'];

const initialMessage: ChatMessage = {
  id: 0,
  role: 'assistant',
  text: 'Hi! I can search the catalog, recommend items, and guide a purchase through the governance gate. What are you looking for?',
};

export function ShopperAssistant({ config, cartCount, onAdd, onOpenCart, onOpenOrders }: ShopperAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [nextId, setNextId] = useState(1);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    const userMessage: ChatMessage = { id: nextId, role: 'user', text: clean };
    setMessages((current) => [...current, userMessage]);
    setNextId((value) => value + 1);
    setInput('');
    setSending(true);
    try {
      const result = await post<ChatResult>('/api/a2a/chat', { message: clean });
      setMessages((current) => [
        ...current,
        { id: nextId + 1, role: 'assistant', text: result.reply, result },
      ]);
      setNextId((value) => value + 2);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          text: error instanceof Error ? error.message : 'The agent could not complete that request.',
          error: true,
        },
      ]);
      setNextId((value) => value + 2);
    } finally {
      setSending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  return (
    <section className="view shopper-view">
      <div className="shopper-hero">
        <div>
          <p className="eyebrow"><Sparkles size={14} /> Agentic shopping, with guardrails</p>
          <h1>What can your agent<br /><span>buy today?</span></h1>
          <p>Conversation in. A bounded, auditable purchase out.</p>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit-ring ring-one" />
          <div className="orbit-ring ring-two" />
          <div className="orbit-core"><Bot size={32} /></div>
          <span className="orbit-label label-one">Discover</span>
          <span className="orbit-label label-two">Authorize</span>
          <span className="orbit-label label-three">Audit</span>
        </div>
      </div>

      <div className="shopper-layout">
        <section className="chat-card">
          <div className="chat-header">
            <div className="agent-avatar"><Bot size={20} /></div>
            <div><strong>Shopper assistant</strong><span><i /> Online · deterministic demo agent</span></div>
            <button className="button button-secondary button-small" onClick={onOpenCart}>
              <ShoppingBag size={15} /> {cartCount}
            </button>
          </div>
          <div className="chat-messages">
            {messages.map((message) => (
              <div key={message.id} className={`message-row ${message.role}`}>
                <div className="message-avatar">{message.role === 'assistant' ? <Bot size={16} /> : <User size={16} />}</div>
                <div className={`message-bubble ${message.error ? 'message-error' : ''}`}>
                  <p>{message.text}</p>
                  {message.result && message.result.items.length > 0 && (
                    <div className="chat-recommendations">
                      {message.result.items.map((item) => (
                        <div className="chat-product" key={item.id}>
                          <span className={`mini-art ${item.accent}`}>{item.emoji}</span>
                          <div><strong>{item.name}</strong><small>{formatMoney(item.pricePaise)}</small></div>
                          <button className="icon-button" onClick={() => onAdd(item)} aria-label={`Add ${item.name} to cart`}>+</button>
                        </div>
                      ))}
                    </div>
                  )}
                  {message.result && message.result.recentOrders.length > 0 && (
                    <button className="text-button chat-order-link" onClick={onOpenOrders}>
                      Open recent orders <ArrowRight size={14} />
                    </button>
                  )}
                  {message.result && message.result.trace.length > 0 && (
                    <details className="agent-trace">
                      <summary>View agent trace</summary>
                      <div>{message.result.trace.map((step: ChatTrace, index) => (
                        <div key={`${step.agent}-${index}`}><span>{step.agent}</span><p>{step.message}</p></div>
                      ))}</div>
                    </details>
                  )}
                </div>
              </div>
            ))}
            {sending && <div className="message-row assistant"><div className="message-avatar"><Bot size={16} /></div><div className="message-bubble typing"><i /><i /><i /></div></div>}
          </div>
          <div className="quick-prompts">
            {quickPrompts.map((prompt) => <button key={prompt} onClick={() => void send(prompt)} disabled={sending}>{prompt}</button>)}
          </div>
          <form className="chat-input" onSubmit={submit}>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask for a product, a budget, or policy help…"
              aria-label="Message the shopper assistant"
            />
            <button className="send-button" type="submit" disabled={sending || !input.trim()} aria-label="Send message"><Send size={18} /></button>
          </form>
        </section>

        <aside className="shopper-side">
          <div className="policy-card">
            <div className="policy-card-heading"><ShieldCheck size={20} /><div><strong>Governance gate</strong><span>Policy before payment</span></div></div>
            <div className="policy-stat"><span>Autonomous limit</span><strong>{config ? formatMoney(config.autonomousStepUpThresholdPaise) : '—'}</strong></div>
            <div className="policy-stat"><span>Hard ceiling</span><strong>{config ? formatMoney(config.hardPerTransactionCeilingPaise) : '—'}</strong></div>
            <div className="policy-stat"><span>Token lifetime</span><strong>{config ? `${config.authorizationTtlMinutes} min` : '—'}</strong></div>
            <div className="policy-footer"><LockKeyhole size={14} /> Single-use authorizations</div>
          </div>
          <div className="how-card">
            <p className="eyebrow">Under the hood</p>
            <h3>Three agents. One accountable flow.</h3>
            <div className="how-step"><span><Zap size={15} /></span><div><strong>Discover</strong><p>Shopper and catalog agents normalize intent.</p></div></div>
            <div className="how-step"><span><CheckCircle2 size={15} /></span><div><strong>Authorize</strong><p>Policy checks decide who must approve.</p></div></div>
            <div className="how-step"><span><ShieldCheck size={15} /></span><div><strong>Audit</strong><p>Every decision joins the hash chain.</p></div></div>
          </div>
        </aside>
      </div>
    </section>
  );
}

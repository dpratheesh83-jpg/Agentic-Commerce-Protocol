import type { OrderStatus } from './types';

export function formatMoney(paise: number): string {
  const hasFraction = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(paise / 100);
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export function statusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    pending: 'Draft order',
    awaiting_approval: 'Needs approval',
    authorized: 'Authorized',
    payment_link_created: 'Payment link ready',
    paid: 'Paid · test mode',
    failed: 'Payment failed',
    denied: 'Policy denied',
  };
  return labels[status];
}

export function platformLabel(platform: string): string {
  const labels: Record<string, string> = {
    northstar: 'Northstar',
    'spice-route': 'Spice Route',
    'mentor-lab': 'Mentor Lab',
  };
  return labels[platform] || platform;
}

export function titleCase(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

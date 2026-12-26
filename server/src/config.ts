import 'dotenv/config';

function numberFromEnv(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return parsed;
}

const rupeesToPaise = (value: number) => Math.round(value * 100);

export const config = {
  port: numberFromEnv('PORT', 5000),
  taxRate: numberFromEnv('TAX_RATE', 0.18),
  autonomousStepUpThresholdPaise: rupeesToPaise(
    numberFromEnv('GOV_AUTONOMOUS_STEP_UP_THRESHOLD', 35_000),
  ),
  hardPerTransactionCeilingPaise: rupeesToPaise(
    numberFromEnv('GOV_HARD_PER_TRANSACTION_CEILING', 50_000),
  ),
  demoUserId: process.env.DEMO_USER_ID || 'user_demo_shopper',
  authorizationTtlMinutes: 30,
} as const;

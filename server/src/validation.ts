import { z } from 'zod';

export const chatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

export const orderSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().trim().min(1).max(100),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(30),
  userId: z.string().trim().min(1).max(100).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const authorizationSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export const approvalSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export const paymentLinkSchema = z.object({
  orderId: z.string().trim().min(1).max(100),
  authorizationRef: z.string().trim().min(1).max(200),
});

export const simulatePaymentSchema = z.object({
  orderId: z.string().trim().min(1).max(100),
  outcome: z.enum(['success', 'failure']),
});

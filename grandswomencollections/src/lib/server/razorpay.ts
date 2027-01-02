import crypto from "node:crypto";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export function getRazorpayPublicKeyId(): string {
  return (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
}

export function isRazorpayConfigured(): boolean {
  return Boolean(getRazorpayPublicKeyId() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

function getAuthHeader(): string {
  const keyId = getRazorpayPublicKeyId();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (!keyId || !keySecret) {
    throw new Error("Razorpay keys are not configured.");
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

function timingSafeHexEquals(expectedHex: string, providedHex: string): boolean {
  if (!expectedHex || !providedHex) return false;
  const a = Buffer.from(expectedHex.trim().toLowerCase(), "utf8");
  const b = Buffer.from(providedHex.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export class RazorpayApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "RazorpayApiError";
  }
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const amount = Math.round(params.amountPaise);
  if (!Number.isFinite(amount) || amount < 100) {
    throw new RazorpayApiError("Minimum order amount is 100 paise.", 400);
  }
  const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: getAuthHeader(),
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      amount,
      currency: params.currency ?? "INR",
      receipt: params.receipt.slice(0, 40),
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new RazorpayApiError(
      `Razorpay order creation failed (${res.status}): ${errText.slice(0, 200)}`,
      res.status,
    );
  }
  return (await res.json()) as RazorpayOrderResponse;
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret) return false;
  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return timingSafeHexEquals(expected, params.razorpaySignature);
}

export function verifyRazorpayWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !signatureHeader) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return timingSafeHexEquals(expected, signatureHeader);
}

export interface RazorpayRefundResponse {
  id: string;
  amount: number;
  currency: string;
  payment_id: string;
  status: string;
  speed_processed?: string;
  speed_requested?: string;
  notes?: Record<string, string>;
}

export async function issueRazorpayRefund(params: {
  paymentId: string;
  amountPaise: number;
  speed?: "normal" | "optimum";
  receipt?: string;
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResponse> {
  const res = await fetch(
    `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: getAuthHeader(),
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        amount: Math.round(params.amountPaise),
        speed: params.speed ?? "normal",
        ...(params.receipt ? { receipt: params.receipt.slice(0, 40) } : {}),
        notes: params.notes ?? {},
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Razorpay refund failed (${res.status}): ${errText.slice(0, 240)}`);
  }
  return (await res.json()) as RazorpayRefundResponse;
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id?: string | null;
  amount: number;
  amount_refunded: number;
  refund_status?: string | null;
  currency: string;
  status: string; // created | authorized | captured | refunded | failed
  method?: string;
  email?: string;
  contact?: string;
  error_description?: string | null;
  created_at: number; // unix seconds
  notes?: Record<string, string>;
}

export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentEntity> {
  const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: { Authorization: getAuthHeader() },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Razorpay payment fetch failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as RazorpayPaymentEntity;
}

export async function fetchRazorpayOrderPayments(
  razorpayOrderId: string,
): Promise<RazorpayPaymentEntity[]> {
  const res = await fetch(
    `${RAZORPAY_API_BASE}/orders/${encodeURIComponent(razorpayOrderId)}/payments`,
    {
      method: "GET",
      headers: { Authorization: getAuthHeader() },
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { items?: RazorpayPaymentEntity[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchRecentRazorpayPayments(count = 25): Promise<RazorpayPaymentEntity[]> {
  const safeCount = Math.min(50, Math.max(1, Math.round(count)));
  const res = await fetch(`${RAZORPAY_API_BASE}/payments?count=${safeCount}`, {
    method: "GET",
    headers: { Authorization: getAuthHeader() },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Razorpay payments list failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = (await res.json()) as { items?: RazorpayPaymentEntity[] };
  return Array.isArray(data.items) ? data.items : [];
}

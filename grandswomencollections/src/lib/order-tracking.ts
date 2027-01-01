export type BoutiqueOrderStatus =
  | "whatsapp_pending"
  | "pending_payment"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type BoutiquePaymentStatus =
  | "manual_whatsapp"
  | "pending"
  | "paid"
  | "partially_refunded"
  | "refunded"
  | "failed";

export interface OrderTrackingEvent {
  status: string;
  title: string;
  note?: string;
  at: string;
}

export interface OrderRefundRecord {
  id: string;
  razorpayRefundId?: string;
  amountPaise: number;
  reason: string;
  status: "pending" | "processed" | "failed" | "manual";
  createdAt: string;
  createdBy?: string;
}

export interface OrderTrackingInfo {
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  estimatedDelivery?: string;
  events: OrderTrackingEvent[];
}

export const ORDER_STATUS_OPTIONS: Array<{ value: BoutiqueOrderStatus; label: string }> = [
  { value: "whatsapp_pending", label: "Awaiting WhatsApp Confirmation" },
  { value: "pending_payment", label: "Awaiting Payment" },
  { value: "confirmed", label: "Confirmed" },
  { value: "packed", label: "Packed & Ready" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

export const PAYMENT_STATUS_OPTIONS: Array<{ value: BoutiquePaymentStatus; label: string }> = [
  { value: "manual_whatsapp", label: "Manual (WhatsApp)" },
  { value: "pending", label: "Pending Online" },
  { value: "paid", label: "Paid" },
  { value: "partially_refunded", label: "Partially Refunded" },
  { value: "refunded", label: "Refunded" },
  { value: "failed", label: "Failed" },
];

export const COURIER_PRESETS = [
  "DTDC",
  "Blue Dart",
  "India Post",
  "Delhivery",
  "Professional Courier",
  "ST Courier",
  "Local Hand Delivery",
] as const;

export const TRACKING_STEPS: Array<{ key: BoutiqueOrderStatus; label: string }> = [
  { key: "whatsapp_pending", label: "Order Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

export function getOrderStatusLabel(status: string): string {
  const match = ORDER_STATUS_OPTIONS.find((opt) => opt.value === status);
  if (match) return match.label;
  return status.replaceAll("_", " ");
}

export function getPaymentStatusLabel(status: string): string {
  const match = PAYMENT_STATUS_OPTIONS.find((opt) => opt.value === status);
  if (match) return match.label;
  return status.replaceAll("_", " ");
}

export function getTrackingStepIndex(status: string): number {
  switch (status) {
    case "whatsapp_pending":
    case "pending_payment":
      return 0;
    case "confirmed":
    case "paid":
    case "processing":
      return 1;
    case "packed":
      return 2;
    case "shipped":
      return 3;
    case "delivered":
      return 4;
    default:
      return -1;
  }
}

export function isSafeTrackingUrl(candidate: string | null | undefined): boolean {
  if (!candidate || !candidate.trim()) return true;
  const trimmed = candidate.trim();
  if (trimmed.length > 512) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function formatInvoiceNumberFromSeq(seq: number, date = new Date()): string {
  // Indian financial year (Apr–Mar), computed in IST.
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth(); // 0-indexed
  const fyStart = month >= 3 ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, "0");
  return `GWC/${fyStart}-${fyEndShort}/${String(seq).padStart(4, "0")}`;
}

export function getOrderStatusBadgeClass(status: string): string {
  switch (status) {
    case "delivered":
      return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "shipped":
      return "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800";
    case "confirmed":
    case "packed":
    case "paid":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "cancelled":
    case "refunded":
      return "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-[#f3ece0] text-[#6d5326] border-[#d8c49e] dark:bg-white/10 dark:text-[#e5c27a] dark:border-white/15";
  }
}

export function getPaymentBadgeClass(status: string): string {
  switch (status) {
    case "paid":
      return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "partially_refunded":
    case "refunded":
      return "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800";
    case "failed":
      return "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-[#f3ece0] text-[#6d5326] border-[#d8c49e] dark:bg-white/10 dark:text-[#e5c27a] dark:border-white/15";
  }
}

export function calculateGstBreakdown(
  amountInr: number,
  customerState: string | undefined,
  gstin: string | undefined,
  ratePercentRaw: number,
): {
  taxableAmountInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalTaxInr: number;
  ratePercent: number;
  isIntraState: boolean;
  isGstInvoice: boolean;
} {
  const isGstInvoice = Boolean(gstin?.trim()) && ratePercentRaw > 0 && ratePercentRaw <= 28;
  if (!isGstInvoice) {
    return {
      taxableAmountInr: amountInr,
      cgstInr: 0,
      sgstInr: 0,
      igstInr: 0,
      totalTaxInr: 0,
      ratePercent: 0,
      isIntraState: false,
      isGstInvoice: false,
    };
  }
  // GST-inclusive pricing (standard Indian retail saree pricing).
  const taxableAmountInr = Number((amountInr / (1 + ratePercentRaw / 100)).toFixed(2));
  const totalTaxInr = Number((amountInr - taxableAmountInr).toFixed(2));
  const normalizedState = (customerState ?? "").trim().toLowerCase();
  const isIntraState =
    normalizedState.includes("puducherry") || normalizedState.includes("pondicherry");
  if (isIntraState) {
    const half = Number((totalTaxInr / 2).toFixed(2));
    return {
      taxableAmountInr,
      cgstInr: half,
      sgstInr: Number((totalTaxInr - half).toFixed(2)),
      igstInr: 0,
      totalTaxInr,
      ratePercent: ratePercentRaw,
      isIntraState: true,
      isGstInvoice: true,
    };
  }
  return {
    taxableAmountInr,
    cgstInr: 0,
    sgstInr: 0,
    igstInr: totalTaxInr,
    totalTaxInr,
    ratePercent: ratePercentRaw,
    isIntraState: false,
    isGstInvoice: true,
  };
}

"use client";

import { Check, ExternalLink, Package, RotateCcw, Truck, XCircle } from "lucide-react";
import {
  TRACKING_STEPS,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  getPaymentBadgeClass,
  getPaymentStatusLabel,
  getTrackingStepIndex,
  isSafeTrackingUrl,
  type OrderTrackingInfo,
} from "@/lib/order-tracking";
import { formatCurrency } from "@/lib/utils";

function formatEventTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso.slice(0, 16);
  }
}

export function OrderTrackingTimeline({
  orderId,
  invoiceNumber,
  status,
  paymentStatus,
  amountPaise,
  refundedAmountPaise = 0,
  cityState,
  tracking,
}: {
  orderId: string;
  invoiceNumber?: string;
  status: string;
  paymentStatus: string;
  amountPaise: number;
  refundedAmountPaise?: number;
  cityState?: string;
  tracking: OrderTrackingInfo;
}) {
  const stepIndex = getTrackingStepIndex(status);
  const isStopped = status === "cancelled" || status === "refunded";
  const safeUrl = tracking.trackingUrl && isSafeTrackingUrl(tracking.trackingUrl) ? tracking.trackingUrl : "";

  return (
    <div className="space-y-6 rounded-2xl border border-ink/10 bg-[#faf7f1] p-5 sm:p-7 dark:border-cream/10 dark:bg-[#171410]">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/10 pb-4 dark:border-cream/10">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-dark dark:text-gold">
            Order #{orderId}
          </p>
          {invoiceNumber && (
            <p className="mt-0.5 text-xs text-ink/60 dark:text-cream/60">
              Invoice: <span className="font-medium text-ink dark:text-cream">{invoiceNumber}</span>
            </p>
          )}
          {cityState && (
            <p className="mt-0.5 text-xs text-ink/55 dark:text-cream/55">Destination: {cityState}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${getOrderStatusBadgeClass(status)}`}
          >
            {getOrderStatusLabel(status)}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${getPaymentBadgeClass(paymentStatus)}`}
          >
            {getPaymentStatusLabel(paymentStatus)}
          </span>
        </div>
      </div>

      {isStopped ? (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
          {status === "refunded" ? (
            <RotateCcw className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>
            This order is currently marked as <strong>{getOrderStatusLabel(status)}</strong>.
            {refundedAmountPaise > 0 && (
              <> Refund recorded: {formatCurrency(Math.round(refundedAmountPaise / 100))}.</>
            )}
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-[440px] items-start justify-between gap-2">
            {TRACKING_STEPS.map((step, idx) => {
              const reached = idx <= stepIndex;
              const current = idx === stepIndex;
              return (
                <div key={step.key} className="relative flex flex-1 flex-col items-center text-center">
                  {idx < TRACKING_STEPS.length - 1 && (
                    <div
                      className={`absolute left-1/2 top-4 h-0.5 w-full ${
                        idx < stepIndex ? "bg-gold" : "bg-ink/10 dark:bg-cream/15"
                      }`}
                    />
                  )}
                  <div
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                      reached
                        ? "border-gold bg-gold text-white"
                        : "border-ink/15 bg-[#faf7f1] text-ink/40 dark:border-cream/20 dark:bg-[#171410] dark:text-cream/40"
                    } ${current ? "ring-4 ring-gold/20" : ""}`}
                  >
                    {reached ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </div>
                  <p
                    className={`mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                      reached ? "text-ink dark:text-cream" : "text-ink/40 dark:text-cream/40"
                    }`}
                  >
                    {step.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(tracking.courierName || tracking.trackingNumber || tracking.estimatedDelivery) && (
        <div className="grid gap-3 rounded-xl border border-ink/10 bg-white/80 p-4 sm:grid-cols-3 dark:border-cream/10 dark:bg-white/[0.03]">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-dark dark:text-gold">
              <Truck className="h-3.5 w-3.5" /> Courier Partner
            </p>
            <p className="mt-1 text-sm font-medium text-ink dark:text-cream">
              {tracking.courierName || "To be assigned"}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-dark dark:text-gold">
              <Package className="h-3.5 w-3.5" /> Tracking / AWB
            </p>
            <p className="mt-1 break-all font-mono text-sm font-medium text-ink dark:text-cream">
              {tracking.trackingNumber || "Pending dispatch"}
            </p>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-gold-dark underline hover:text-gold dark:text-gold"
              >
                Open courier tracking <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-dark dark:text-gold">
              Estimated Delivery
            </p>
            <p className="mt-1 text-sm font-medium text-ink dark:text-cream">
              {tracking.estimatedDelivery || "5–7 business days"}
            </p>
          </div>
        </div>
      )}

      {refundedAmountPaise > 0 && !isStopped && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200">
          Partial refund recorded:{" "}
          <strong>{formatCurrency(Math.round(refundedAmountPaise / 100))}</strong> of{" "}
          {formatCurrency(Math.round(amountPaise / 100))}.
        </div>
      )}

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/50 dark:text-cream/50">
          Timeline
        </p>
        <ol className="mt-3 space-y-3 border-l border-gold/40 pl-4">
          {[...tracking.events].reverse().map((ev, i) => (
            <li key={`${ev.at}-${i}`} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold" />
              <p className="text-sm font-medium text-ink dark:text-cream">{ev.title}</p>
              {ev.note && <p className="mt-0.5 text-xs text-ink/65 dark:text-cream/65">{ev.note}</p>}
              <p className="mt-0.5 text-[11px] text-ink/45 dark:text-cream/45">
                {formatEventTime(ev.at)} IST
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

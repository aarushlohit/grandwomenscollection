"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface RazorpayLivePayment {
  id: string;
  razorpayOrderId: string | null;
  amountPaise: number;
  refundedPaise: number;
  remainingRefundablePaise: number;
  status: string;
  method: string;
  email: string;
  contact: string;
  errorDescription: string;
  createdAt: string;
  matchedOrder: {
    orderId: string;
    status: string;
    paymentStatus: string;
    invoiceNumber?: string;
  } | null;
  needsAttention: boolean;
}

export function RazorpayPaymentsPanel({ onRefunded }: { onRefunded?: () => void }) {
  const [configured, setConfigured] = useState(true);
  const [payments, setPayments] = useState<RazorpayLivePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadPayments() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/razorpay/payments", { cache: "no-store" });
      const data = (await res.json()) as {
        configured?: boolean;
        payments?: RazorpayLivePayment[];
        error?: string;
      };
      setConfigured(data.configured !== false);
      if (!res.ok) {
        setError(data.error || "Could not fetch Razorpay payments.");
        return;
      }
      setPayments(Array.isArray(data.payments) ? data.payments : []);
    } catch {
      setError("Network error fetching Razorpay payments.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPayments();
  }, []);

  async function refundDirect(p: RazorpayLivePayment) {
    const remainingInr = p.remainingRefundablePaise / 100;
    const reason = window.prompt(
      `Refund reason for ${p.id} (remaining INR ${remainingInr.toFixed(2)}):`,
      p.needsAttention ? "Payment captured before order completed" : "Customer refund request",
    );
    if (!reason || reason.trim().length < 3) return;
    if (
      !window.confirm(
        `Issue FULL remaining refund of INR ${remainingInr.toFixed(2)} directly via Razorpay for ${p.id}?`,
      )
    ) {
      return;
    }

    setBusyId(p.id);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/razorpay/payments/${encodeURIComponent(p.id)}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim(), speed: "normal" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        refundId?: string;
        syncedOrderId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Direct refund failed.");
        return;
      }
      setFeedback(
        `Refund ${data.refundId} issued for ${p.id}${data.syncedOrderId ? ` and synced to order ${data.syncedOrderId}` : ""}.`,
      );
      await loadPayments();
      onRefunded?.();
    } catch {
      setError("Network error while issuing direct refund.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#e6dfd1] bg-white py-14 text-sm text-[#6b6054]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading live Razorpay payments…
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="rounded-2xl border border-[#e6dfd1] bg-white p-8 text-center">
        <CreditCard className="mx-auto h-8 w-8 text-[#9a7230]" />
        <p className="mt-3 text-sm font-medium text-[#1f1a15]">Razorpay keys are not added yet.</p>
        <p className="mt-1 text-xs text-[#6b6054]">
          Once you add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in Vercel, every captured, failed, or unsynced online payment will appear here for 1-click refund.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-[#5b5248]">
          Shows live payments directly from Razorpay — even if a customer closed their tab or payment failed before the website order finished saving.
        </p>
        <button
          type="button"
          onClick={() => void loadPayments()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e6dfd1] bg-white px-3.5 text-xs font-semibold text-[#1f1a15] hover:border-[#9a7230]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Sync Razorpay
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {payments.length === 0 ? (
        <div className="rounded-2xl border border-[#e6dfd1] bg-white p-10 text-center text-sm text-[#6b6054]">
          No Razorpay payments found yet.
        </div>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => {
            const canRefund =
              (p.status === "captured" || p.status === "authorized" || p.status === "partially_refunded") &&
              p.remainingRefundablePaise > 0;
            return (
              <div
                key={p.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 ${
                  p.needsAttention ? "border-amber-400 bg-amber-50/40" : "border-[#e6dfd1]"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#1f1a15]">{p.id}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                          p.status === "captured"
                            ? "bg-emerald-50 text-emerald-800"
                            : p.status === "failed"
                              ? "bg-rose-50 text-rose-800"
                              : p.status === "refunded"
                                ? "bg-violet-50 text-violet-800"
                                : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {p.status}
                      </span>
                      {p.needsAttention && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-amber-950">
                          <AlertTriangle className="h-3 w-3" /> Unsynced / Needs Refund or Check
                        </span>
                      )}
                    </div>
                    <p className="mt-1 break-all text-xs text-[#6b6054]">
                      {p.email || "No email"} {p.contact ? `· ${p.contact}` : ""} · {p.method.toUpperCase()} ·{" "}
                      {new Date(p.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="mt-1 text-xs text-[#4f463c]">
                      {p.matchedOrder
                        ? `Linked Order: ${p.matchedOrder.invoiceNumber || p.matchedOrder.orderId} (${p.matchedOrder.paymentStatus})`
                        : "Not linked to a completed website order"}
                    </p>
                    {p.status === "failed" && (
                      <p className="mt-1 text-[11px] text-rose-700">
                        {p.errorDescription || "Payment failed at bank/UPI."} Failed payments are not captured — any bank debit auto-reverses in 5–7 business days.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-2 text-left sm:text-right">
                      <p className="font-serif text-xl lining-nums tabular-nums text-[#1f1a15]">
                        {formatCurrency(Math.round(p.amountPaise / 100))}
                      </p>
                      {p.refundedPaise > 0 && (
                        <p className="text-[11px] text-violet-700">
                          Refunded {formatCurrency(Math.round(p.refundedPaise / 100))}
                        </p>
                      )}
                    </div>
                    {canRefund && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void refundDirect(p)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {busyId === p.id ? "Refunding…" : "Refund Payment"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, Search, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { OrderTrackingTimeline } from "@/components/site/order-tracking-timeline";
import { TURNSTILE_SITE_KEY, TurnstileWidget, type TurnstileHandle } from "@/components/site/turnstile-widget";
import { useAuth } from "@/components/auth-provider";
import { useCartStore } from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import { formatCurrency } from "@/lib/utils";
import type { OrderTrackingInfo } from "@/lib/order-tracking";

interface LookupOrderResult {
  id: string;
  invoiceNumber?: string;
  status: string;
  paymentStatus: string;
  channel: string;
  amountPaise: number;
  refundedAmountPaise: number;
  cityState: string;
  items: Array<{ title: string; quantity: number; size: string; color: string }>;
  tracking: OrderTrackingInfo;
  createdAt: string;
}

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialOrderId = searchParams.get("orderId")?.trim() ?? "";
  const { user } = useAuth();
  const { orders } = useCartStore();
  const { refreshAccountCart } = useCartSync();

  const [orderRef, setOrderRef] = useState(initialOrderId);
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LookupOrderResult | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  useEffect(() => {
    if (user) {
      void refreshAccountCart();
    }
  }, [user, refreshAccountCart]);

  const matchedSignedInOrder =
    initialOrderId && user ? orders.find((o) => o.id === initialOrderId || o.invoiceNumber === initialOrderId) : null;

  async function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderRef: orderRef.trim(),
          contact: contact.trim(),
          ...(turnstileToken ? { "cf-turnstile-response": turnstileToken } : {}),
        }),
      });
      const data = (await res.json()) as { order?: LookupOrderResult; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || "No matching order found. Double-check your Order ID and email/phone.");
        return;
      }
      setResult(data.order);
    } catch {
      setError("Network error while checking order status. Please retry.");
    } finally {
      setLoading(false);
      turnstileRef.current?.reset();
    }
  }

  return (
    <section className="mx-auto max-w-[980px] px-5 pb-24 pt-12 md:px-8">
      <div className="max-w-2xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-gold-dark dark:text-gold">
          Live dispatch updates
        </p>
        <h1 className="mt-3 font-serif text-[clamp(2.6rem,6vw,4.8rem)] font-light leading-[0.95] tracking-[-0.03em] text-ink dark:text-cream">
          Track your order.
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink/65 dark:text-cream/65">
          Enter your Order ID or Invoice Number along with your email or phone number to view live shipping and refund updates.
        </p>
      </div>

      {matchedSignedInOrder && !result && (
        <div className="mt-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-2xl font-light text-ink dark:text-cream">
              Your selected order
            </h2>
            <Link
              href="/orders"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-dark underline dark:text-gold"
            >
              View all orders
            </Link>
          </div>
          <OrderTrackingTimeline
            orderId={matchedSignedInOrder.id}
            invoiceNumber={matchedSignedInOrder.invoiceNumber}
            status={matchedSignedInOrder.status}
            paymentStatus={matchedSignedInOrder.paymentStatus || "manual_whatsapp"}
            amountPaise={matchedSignedInOrder.amountPaise}
            refundedAmountPaise={matchedSignedInOrder.refundedAmountPaise}
            cityState={[matchedSignedInOrder.shippingAddress?.city, matchedSignedInOrder.shippingAddress?.state]
              .filter(Boolean)
              .join(", ")}
            tracking={
              matchedSignedInOrder.tracking ?? {
                courierName: matchedSignedInOrder.carrier,
                trackingNumber: matchedSignedInOrder.trackingNumber,
                events: [
                  {
                    status: matchedSignedInOrder.status,
                    title: "Order recorded",
                    at: matchedSignedInOrder.createdAt,
                  },
                ],
              }
            }
          />
        </div>
      )}

      <form
        onSubmit={(e) => void handleLookup(e)}
        className="mt-10 rounded-2xl border border-ink/10 bg-white/80 p-5 shadow-sm sm:p-7 dark:border-cream/10 dark:bg-white/[0.04]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/60 dark:text-cream/60">
              Order ID or Invoice Number
            </span>
            <input
              required
              value={orderRef}
              onChange={(e) => setOrderRef(e.target.value)}
              placeholder="e.g. GWC/2026-27/0001"
              className="mt-1.5 h-12 w-full rounded-xl border border-ink/15 bg-transparent px-4 text-base outline-none focus:border-gold sm:text-sm dark:border-cream/20"
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/60 dark:text-cream/60">
              Order Email or Phone
            </span>
            <input
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Email or 10-digit phone"
              className="mt-1.5 h-12 w-full rounded-xl border border-ink/15 bg-transparent px-4 text-base outline-none focus:border-gold sm:text-sm dark:border-cream/20"
            />
          </label>
        </div>

        {TURNSTILE_SITE_KEY && (
          <TurnstileWidget
            ref={turnstileRef}
            action="track_order"
            onToken={setTurnstileToken}
            className="mt-4"
          />
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <p className="flex items-center gap-1.5 text-xs text-ink/55 dark:text-cream/55">
            <ShieldCheck className="h-3.5 w-3.5 text-gold" /> Contact verification protects your delivery details.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-7 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream transition hover:bg-gold-dark disabled:opacity-60 dark:bg-cream dark:text-ink"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Track Order
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div className="mt-8 space-y-5">
          <OrderTrackingTimeline
            orderId={result.id}
            invoiceNumber={result.invoiceNumber}
            status={result.status}
            paymentStatus={result.paymentStatus}
            amountPaise={result.amountPaise}
            refundedAmountPaise={result.refundedAmountPaise}
            cityState={result.cityState}
            tracking={result.tracking}
          />
          <div className="rounded-2xl border border-ink/10 bg-white/75 p-5 dark:border-cream/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3 dark:border-cream/10">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark dark:text-gold">
                Items Summary
              </p>
              <p className="font-serif text-xl lining-nums tabular-nums">
                {formatCurrency(Math.round(result.amountPaise / 100))}
              </p>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-ink/75 dark:text-cream/75">
              {result.items.map((item, idx) => (
                <li key={idx}>
                  {item.title} × {item.quantity} ({item.color}, {item.size})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {user && orders.length > 0 && !matchedSignedInOrder && !result && (
        <div className="mt-12">
          <h2 className="font-serif text-2xl font-light text-ink dark:text-cream">
            Your recent orders
          </h2>
          <div className="mt-4 space-y-3">
            {orders.slice(0, 5).map((order) => (
              <Link
                key={order.id}
                href={`/track?orderId=${encodeURIComponent(order.id)}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white/75 px-4 py-3.5 text-sm transition hover:border-gold dark:border-cream/10 dark:bg-white/[0.03]"
              >
                <div>
                  <p className="font-semibold text-ink dark:text-cream">
                    {order.invoiceNumber || `Order #${order.id}`}
                  </p>
                  <p className="text-xs text-ink/55 dark:text-cream/55">
                    {order.items.length} item{order.items.length === 1 ? "" : "s"} · {formatCurrency(Math.round(order.amountPaise / 100))}
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-dark dark:text-gold">
                  View tracking →
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default function TrackOrderPage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f7f4ed] pt-24 text-[#171310] dark:bg-[#14120f] dark:text-[#f7f4ed]">
        <Suspense fallback={<div className="mx-auto max-w-[980px] px-5 py-20 text-sm text-ink/60">Loading order tracker…</div>}>
          <TrackOrderContent />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

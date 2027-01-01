"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Download, MessageCircle, Plus, Truck } from "lucide-react";
import { AccountEmptyState, AccountShell } from "@/components/site/account-shell";
import { CartHistorySection } from "@/components/site/cart-history-section";
import { useAuth } from "@/components/auth-provider";
import { useCartStore } from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import {
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  getPaymentBadgeClass,
  getPaymentStatusLabel,
} from "@/lib/order-tracking";
import { getWhatsAppNumber } from "@/lib/whatsapp";
import { formatCurrency } from "@/lib/utils";
import type { ProductColor, ProductSize } from "@/types";

export default function OrdersPage() {
  const { user, loading } = useAuth();
  const { orders, history, syncStatus, addItem } = useCartStore();
  const { getIdToken, refreshAccountCart, syncReplace } = useCartSync();
  const [reOrderedKey, setReOrderedKey] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    if (!user) return;
    void refreshAccountCart();
  }, [user, refreshAccountCart]);

  async function downloadInvoice(orderId: string, invoiceNumber?: string) {
    setDownloadError("");
    setDownloadingId(orderId);
    try {
      const token = await getIdToken();
      if (!token) {
        setDownloadError("Please sign in again to download your invoice.");
        return;
      }
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/invoice`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setDownloadError("Could not generate the invoice PDF right now.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `GWC-Invoice-${(invoiceNumber || orderId).replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setDownloadError("Network error downloading invoice.");
    } finally {
      setDownloadingId(null);
    }
  }

  function reAddOrderItems(orderId: string, items: Array<{ productId?: string; quantity: number; size: string; color: string }>) {
    let lastItems = useCartStore.getState().items;
    let lastEvent:
      | {
          action: "added";
          productId: string;
          quantity: number;
          size: ProductSize;
          color: ProductColor;
        }
      | undefined;
    for (const item of items) {
      if (!item.productId) continue;
      const cartItem = {
        productId: item.productId,
        quantity: Math.min(20, Math.max(1, item.quantity || 1)),
        size: (item.size || "Free Size") as ProductSize,
        color: (item.color || "Gold") as ProductColor,
      };
      lastItems = addItem(cartItem, { recordGuestEvent: false });
      lastEvent = { action: "added", ...cartItem };
    }
    if (user && lastEvent) {
      void syncReplace(lastItems, lastEvent);
    }
    setReOrderedKey(orderId);
    window.setTimeout(() => setReOrderedKey((current) => (current === orderId ? null : current)), 1800);
  }

  return (
    <AccountShell eyebrow="Purchases, invoices & tracking" title="Your orders" active="/orders">
      {loading || (user && syncStatus === "syncing" && orders.length === 0 && history.length === 0) ? (
        <div className="border-y border-ink/10 py-14 text-sm text-ink/55 dark:border-cream/10 dark:text-cream/55">
          Loading your orders and cart history…
        </div>
      ) : !user ? (
        <div>
          <AccountEmptyState
            icon="order"
            title="Sign in to view your orders."
            description="Your invoices, live shipment tracking, refund status, and bag history are linked to your account."
          />
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login?next=/orders"
              className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink"
            >
              Sign in
            </Link>
            <Link
              href="/track"
              className="inline-flex min-h-12 items-center gap-2 rounded-md border border-ink/20 px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-gold dark:border-cream/20 dark:text-cream"
            >
              <Truck className="h-4 w-4" /> Track by Order ID
            </Link>
          </div>
        </div>
      ) : (
        <div>
          {downloadError && (
            <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200">
              {downloadError}
            </p>
          )}
          {orders.length === 0 ? (
            <div>
              <AccountEmptyState
                icon="order"
                title="No orders yet."
                description="Once you complete an order online or on WhatsApp, its invoice PDF, live tracking, and status will appear here."
              />
              <Link
                href="/shop"
                className="mt-8 inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink"
              >
                Explore the collection
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const paymentStatus = order.paymentStatus || (order.channel === "razorpay" ? "pending" : "manual_whatsapp");
                const courier = order.tracking?.courierName || order.carrier;
                const awb = order.tracking?.trackingNumber || order.trackingNumber;
                const refundMsg = encodeURIComponent(
                  `Hello Grand Women's Collections! I need support / refund assistance for Order ${order.invoiceNumber || order.id}.`,
                );
                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-ink/10 bg-[#f8f5ef] p-5 sm:p-6 dark:border-cream/10 dark:bg-[#15130f]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/10 pb-4 dark:border-cream/10">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-dark dark:text-gold">
                          {order.invoiceNumber ? `Invoice ${order.invoiceNumber}` : `Order #${order.id}`}
                        </p>
                        {order.invoiceNumber && (
                          <p className="mt-0.5 text-[11px] text-ink/50 dark:text-cream/50">Order ID: {order.id}</p>
                        )}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${getOrderStatusBadgeClass(order.status)}`}
                          >
                            {getOrderStatusLabel(order.status)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${getPaymentBadgeClass(paymentStatus)}`}
                          >
                            {getPaymentStatusLabel(paymentStatus)}
                          </span>
                        </div>
                      </div>
                      <p className="font-serif text-2xl lining-nums tabular-nums text-ink dark:text-cream">
                        {formatCurrency(Math.round((order.amountPaise ?? 0) / 100))}
                      </p>
                    </div>

                    {order.items.length > 0 && (
                      <ul className="mt-4 space-y-2 text-sm text-ink/75 dark:text-cream/75">
                        {order.items.map((item, idx) => (
                          <li key={idx} className="flex justify-between gap-4">
                            <span>
                              {item.title} × {item.quantity} ({item.color}, {item.size})
                            </span>
                            <span className="lining-nums tabular-nums">
                              {formatCurrency(Math.round((item.lineTotalPaise || item.pricePaise * item.quantity) / 100))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {(order.refundedAmountPaise ?? 0) > 0 && (
                      <p className="mt-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200">
                        Refunded: <strong>{formatCurrency(Math.round((order.refundedAmountPaise ?? 0) / 100))}</strong>
                        {order.refunds && order.refunds.length > 0 && (
                          <> · Ref: {order.refunds[order.refunds.length - 1].id}</>
                        )}
                      </p>
                    )}

                    {awb && (
                      <p className="mt-3 text-xs text-ink/60 dark:text-cream/60">
                        Courier: <strong>{courier || "Partner"}</strong> · Tracking: <span className="font-mono">{awb}</span>
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-ink/10 pt-4 dark:border-cream/10">
                      <Link
                        href={`/track?orderId=${encodeURIComponent(order.id)}`}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink"
                      >
                        <Truck className="h-3.5 w-3.5" /> Track Order
                      </Link>
                      <button
                        type="button"
                        disabled={downloadingId === order.id}
                        onClick={() => void downloadInvoice(order.id, order.invoiceNumber)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/20 px-4 text-[10px] font-semibold uppercase tracking-[0.14em] hover:border-gold disabled:opacity-60 dark:border-cream/20"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === order.id ? "Generating…" : "Invoice PDF"}
                      </button>
                      {order.items.some((item) => item.productId) && (
                        <button
                          type="button"
                          onClick={() => reAddOrderItems(order.id, order.items)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] hover:border-gold dark:border-cream/20"
                        >
                          {reOrderedKey === order.id ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {reOrderedKey === order.id ? "Added" : "Re-order"}
                        </button>
                      )}
                      {paymentStatus !== "refunded" && (
                        <a
                          href={`https://wa.me/${getWhatsAppNumber()}?text=${refundMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/70 hover:border-gold dark:border-cream/20 dark:text-cream/70"
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> Help / Refund
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <CartHistorySection
            history={history}
            includeOrders={false}
            title="Previous cart history"
            emptyCopy="Any pieces you add, merge on login, remove, or purchase will be logged here."
          />
        </div>
      )}
    </AccountShell>
  );
}

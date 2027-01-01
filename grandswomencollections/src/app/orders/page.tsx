"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { AccountEmptyState, AccountShell } from "@/components/site/account-shell";
import { CartHistorySection } from "@/components/site/cart-history-section";
import { useAuth } from "@/components/auth-provider";
import { useCartStore } from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import { formatCurrency } from "@/lib/utils";
import type { ProductColor, ProductSize } from "@/types";

export default function OrdersPage() {
  const { user, loading } = useAuth();
  const { orders, history, syncStatus, addItem } = useCartStore();
  const { refreshAccountCart, syncReplace } = useCartSync();
  const [reOrderedKey, setReOrderedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void refreshAccountCart();
  }, [user, refreshAccountCart]);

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
    <AccountShell eyebrow="Purchases & bag history" title="Your orders" active="/orders">
      {loading || (user && syncStatus === "syncing" && orders.length === 0 && history.length === 0) ? (
        <div className="border-y border-ink/10 py-14 text-sm text-ink/55 dark:border-cream/10 dark:text-cream/55">
          Loading your orders and cart history…
        </div>
      ) : !user ? (
        <div>
          <AccountEmptyState
            icon="order"
            title="Sign in to view your orders."
            description="Your WhatsApp order references, insured dispatch tracking, and previous cart history are linked to your account."
          />
          <Link
            href="/login?next=/orders"
            className="mt-8 inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <div>
          {orders.length === 0 ? (
            <div>
              <AccountEmptyState
                icon="order"
                title="No orders yet."
                description="Once you place an order on WhatsApp, its reference, items, delivery details, and status will appear here."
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
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-ink/10 bg-[#f8f5ef] p-6 dark:border-cream/10 dark:bg-[#15130f]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-4 dark:border-cream/10">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-dark dark:text-gold">
                        Order #{order.id}
                      </p>
                      <p className="mt-1 text-sm font-medium capitalize text-ink dark:text-cream">
                        Status: {order.status.replaceAll("_", " ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <p className="font-serif text-2xl lining-nums tabular-nums text-ink dark:text-cream">
                        {formatCurrency(Math.round((order.amountPaise ?? 0) / 100))}
                      </p>
                      {order.items.some((item) => item.productId) && (
                        <button
                          type="button"
                          onClick={() => reAddOrderItems(order.id, order.items)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] hover:border-gold dark:border-cream/20"
                        >
                          {reOrderedKey === order.id ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {reOrderedKey === order.id ? "Added to bag" : "Re-order"}
                        </button>
                      )}
                    </div>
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
                  {order.trackingNumber && (
                    <p className="mt-4 text-xs text-ink/60 dark:text-cream/60">
                      Carrier: {order.carrier} · Tracking: {order.trackingNumber}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <CartHistorySection
            history={history}
            includeOrders={false}
            title="Previous cart history"
            emptyCopy="Any pieces you add, merge on login, remove, or send to WhatsApp will be logged here."
          />
        </div>
      )}
    </AccountShell>
  );
}

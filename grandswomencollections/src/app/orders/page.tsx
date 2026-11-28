"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, getDocs, orderBy, query, where } from "firebase/firestore";
import { AccountEmptyState, AccountShell } from "@/components/site/account-shell";
import { useAuth } from "@/components/auth-provider";
import { getClientFirestore } from "@/lib/firebase/client";
import { formatCurrency } from "@/lib/utils";

interface CustomerOrder {
  id: string;
  status: string;
  amountPaise: number;
  items?: Array<{ title?: string; quantity?: number; size?: string; color?: string; pricePaise?: number }>;
  trackingNumber?: string;
  carrier?: string;
}

export default function OrdersPage() {
  const { user, loading, configured } = useAuth();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!user || !configured) return;
    let cancelled = false;
    setFetching(true);
    void (async () => {
      try {
        const q = query(
          collection(getClientFirestore(), "orders"),
          where("userId", "==", user.uid),
          orderBy("createdAt", "desc"),
        );
        const snap = await getDocs(q);
        if (!cancelled) {
          setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerOrder, "id">) })));
        }
      } catch {
        if (!cancelled) setOrders([]);
      } finally {
        if (!cancelled) setFetching(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, configured]);

  return (
    <AccountShell eyebrow="Purchases & delivery" title="Your orders" active="/orders">
      {loading || fetching ? (
        <div className="border-y border-ink/10 py-14 text-sm text-ink/55 dark:border-cream/10 dark:text-cream/55">
          Loading your orders…
        </div>
      ) : !user ? (
        <div>
          <AccountEmptyState
            icon="order"
            title="Sign in to view your orders."
            description="Your payment confirmations, insured dispatch tracking and order history are linked to your account."
          />
          <Link href="/login" className="mt-8 inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink">
            Sign in
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <div>
          <AccountEmptyState
            icon="order"
            title="No orders yet."
            description="Once you place an order, its payment confirmation, insured dispatch, delivery timeline, invoice and return options will be available here."
          />
          <Link href="/shop" className="mt-8 inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink">
            Explore the collection
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="rounded-2xl border border-ink/10 bg-[#f8f5ef] p-6 dark:border-cream/10 dark:bg-[#15130f]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-4 dark:border-cream/10">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-dark dark:text-gold">Order #{order.id}</p>
                  <p className="mt-1 text-sm font-medium capitalize text-ink dark:text-cream">Status: {order.status}</p>
                </div>
                <p className="font-serif text-2xl text-ink dark:text-cream">
                  {formatCurrency(Math.round((order.amountPaise ?? 0) / 100))}
                </p>
              </div>
              {order.items && order.items.length > 0 && (
                <ul className="mt-4 space-y-2 text-sm text-ink/75 dark:text-cream/75">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>{item.title ?? "Piece"} × {item.quantity ?? 1} ({item.size}, {item.color})</span>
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
    </AccountShell>
  );
}

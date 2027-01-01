"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, History, Plus, ShoppingBag } from "lucide-react";
import {
  useCartStore,
  type ClientCartHistoryEntry,
  type ClientCartHistoryItem,
  type ClientOrderRecord,
} from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import { useAuth } from "@/components/auth-provider";
import { formatCurrency } from "@/lib/utils";
import type { ProductColor, ProductSize } from "@/types";

const ACTION_META: Record<ClientCartHistoryEntry["action"], { label: string; className: string }> = {
  added: {
    label: "Added to bag",
    className: "border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#8a6523] dark:text-[#e5c27a]",
  },
  updated: {
    label: "Updated quantity",
    className: "border-[#281e16]/15 bg-[#281e16]/5 text-[#5b5248] dark:border-white/15 dark:bg-white/5 dark:text-[#eee9de]/75",
  },
  removed: {
    label: "Removed",
    className: "border-rose-700/20 bg-rose-700/8 text-rose-800 dark:text-rose-200",
  },
  merged: {
    label: "Merged with previous bag",
    className: "border-sky-700/20 bg-sky-700/8 text-sky-900 dark:text-sky-200",
  },
  checkout_initiated: {
    label: "WhatsApp order",
    className: "border-emerald-700/25 bg-emerald-700/10 text-emerald-800 dark:text-emerald-200",
  },
  cleared: {
    label: "Bag cleared",
    className: "border-[#281e16]/15 bg-[#281e16]/5 text-[#5b5248] dark:border-white/15 dark:bg-white/5 dark:text-[#eee9de]/70",
  },
};

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CartHistorySection({
  history,
  orders,
  title = "Previous cart & order history",
  includeOrders = true,
  emptyCopy = "Your previous bags, added pieces, and WhatsApp orders will appear here automatically.",
}: {
  history: ClientCartHistoryEntry[];
  orders?: ClientOrderRecord[];
  title?: string;
  includeOrders?: boolean;
  emptyCopy?: string;
}) {
  const { user } = useAuth();
  const addItem = useCartStore((state) => state.addItem);
  const { syncReplace } = useCartSync();
  const [reAddedKey, setReAddedKey] = useState<string | null>(null);

  function reAddItem(item: {
    productId?: string;
    quantity: number;
    size: string;
    color: string;
    key: string;
  }) {
    if (!item.productId) return;
    const cartItem = {
      productId: item.productId,
      quantity: Math.min(20, Math.max(1, item.quantity || 1)),
      size: (item.size || "Free Size") as ProductSize,
      color: (item.color || "Gold") as ProductColor,
    };
    const nextItems = addItem(cartItem, { recordGuestEvent: !user });
    if (user) {
      void syncReplace(nextItems, { action: "added", ...cartItem });
    }
    setReAddedKey(item.key);
    window.setTimeout(() => setReAddedKey((current) => (current === item.key ? null : current)), 1600);
  }

  function reAddSnapshot(entryId: string, item: ClientCartHistoryItem, idx: number) {
    reAddItem({
      productId: item.productId,
      quantity: item.quantity,
      size: item.size,
      color: item.color,
      key: `${entryId}-${idx}`,
    });
  }

  const orderList = includeOrders ? orders ?? [] : [];
  const hasAny = history.length > 0 || orderList.length > 0;

  return (
    <section className="mt-16 border-t border-[#281e16]/12 pt-12 dark:border-white/12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <History className="h-5 w-5 text-[#b98a3d]" />
          <h2 className="font-serif text-3xl font-light text-[#171310] dark:text-[#f7f4ed]">{title}</h2>
        </div>
        {hasAny && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#716b63] lining-nums tabular-nums">
            {history.length} bag event{history.length === 1 ? "" : "s"}
            {includeOrders ? ` · ${orderList.length} order${orderList.length === 1 ? "" : "s"}` : ""}
          </p>
        )}
      </div>

      {!hasAny ? (
        <p className="mt-5 text-sm text-[#716b63] dark:text-[#eee9de]/55">{emptyCopy}</p>
      ) : (
        <div className="mt-8 space-y-8">
          {orderList.length > 0 && (
            <div className="space-y-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9b722f] dark:text-[#e5c27a]">
                Past WhatsApp orders
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {orderList.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[#281e16]/10 bg-white/70 p-5 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#281e16]/8 pb-3 dark:border-white/10">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9b722f] dark:text-[#e5c27a]">
                          Ref #{order.id.slice(0, 10)}
                        </p>
                        <p className="mt-1 text-xs text-[#716b63] dark:text-[#eee9de]/60" suppressHydrationWarning>
                          {formatDate(order.createdAt)} ·{" "}
                          <span className="capitalize">{order.status.replaceAll("_", " ")}</span>
                        </p>
                      </div>
                      <p className="font-serif text-xl font-medium lining-nums tabular-nums">
                        {formatCurrency(Math.round((order.amountPaise ?? 0) / 100))}
                      </p>
                    </div>
                    <ul className="mt-3 space-y-2.5">
                      {order.items.map((item, idx) => {
                        const key = `order-${order.id}-${idx}`;
                        return (
                          <li key={key} className="flex items-center justify-between gap-3 text-sm">
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#171310] dark:text-[#f7f4ed]">{item.title}</p>
                              <p className="text-xs text-[#716b63] dark:text-[#eee9de]/55">
                                {item.color} · {item.size} · Qty {item.quantity}
                              </p>
                            </div>
                            {item.productId && (
                              <button
                                type="button"
                                onClick={() =>
                                  reAddItem({
                                    productId: item.productId,
                                    quantity: item.quantity,
                                    size: item.size,
                                    color: item.color,
                                    key,
                                  })
                                }
                                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#281e16]/15 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] hover:border-[#b98a3d] hover:text-[#9b722f] dark:border-white/15"
                              >
                                {reAddedKey === key ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                                {reAddedKey === key ? "Added" : "Re-add"}
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9b722f] dark:text-[#e5c27a]">
                Bag activity timeline
              </p>
              <div className="space-y-3">
                {history.map((entry) => {
                  const meta = ACTION_META[entry.action] ?? ACTION_META.updated;
                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-[#281e16]/10 bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                          {entry.note && (
                            <span className="text-xs text-[#5b5248] dark:text-[#eee9de]/65">{entry.note}</span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#716b63] lining-nums tabular-nums dark:text-[#eee9de]/50" suppressHydrationWarning>
                          {formatDate(entry.createdAt)}
                        </span>
                      </div>

                      {entry.items.length > 0 && (
                        <ul className="mt-4 divide-y divide-[#281e16]/8 dark:divide-white/8">
                          {entry.items.map((item, idx) => {
                            const key = `${entry.id}-${idx}`;
                            return (
                              <li key={key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                <div className="flex min-w-0 items-center gap-3">
                                  <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-[#e6dfd1] dark:bg-white/5">
                                    {item.image ? (
                                      <Image src={item.image} alt={item.title} fill className="object-cover" sizes="40px" />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-[#9b722f]/60">
                                        <ShoppingBag className="h-4 w-4" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    {item.slug ? (
                                      <Link
                                        href={`/shop/${item.slug}`}
                                        className="block truncate text-sm font-medium text-[#171310] hover:text-[#9b722f] dark:text-[#f7f4ed]"
                                      >
                                        {item.title}
                                      </Link>
                                    ) : (
                                      <p className="truncate text-sm font-medium text-[#171310] dark:text-[#f7f4ed]">
                                        {item.title}
                                      </p>
                                    )}
                                    <p className="text-xs text-[#716b63] lining-nums tabular-nums dark:text-[#eee9de]/55">
                                      {item.color} · {item.size} · Qty {item.quantity}
                                      {item.unitPrice > 0 ? ` · ${formatCurrency(item.unitPrice * item.quantity)}` : ""}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => reAddSnapshot(entry.id, item, idx)}
                                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#281e16]/15 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors hover:border-[#b98a3d] hover:text-[#9b722f] dark:border-white/15"
                                >
                                  {reAddedKey === key ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                                  {reAddedKey === key ? "Added" : "Add to bag"}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

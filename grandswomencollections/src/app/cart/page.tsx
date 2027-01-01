"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CartHistorySection } from "@/components/site/cart-history-section";
import { useCartStore } from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import { useAuth } from "@/components/auth-provider";
import { useCatalog } from "@/components/catalog-provider";
import { formatCurrency } from "@/lib/utils";
import { buildWhatsAppOrderUrl, calculateShipping } from "@/lib/whatsapp";
import type { CartItem } from "@/types";

export default function CartPage() {
  const { user, loading: authLoading } = useAuth();
  const { products, loaded: catalogLoaded } = useCatalog();
  const {
    items,
    history,
    orders,
    syncStatus,
    mergeNotice,
    updateQuantity,
    removeItem,
    clearCart,
    setMergeNotice,
  } = useCartStore();
  const { syncReplace, refreshAccountCart, getIdToken } = useCartSync();
  const [coupon, setCoupon] = useState("");
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [orderError, setOrderError] = useState("");

  const cartItems = items
    .map((item) => ({ ...item, product: products.find((product) => product.id === item.productId) }))
    .filter((item) => item.product);
  const subtotal = cartItems.reduce((sum, item) => sum + (item.product?.price ?? 0) * item.quantity, 0);
  const shipping = calculateShipping(subtotal);
  const total = subtotal + shipping;
  const trimmedCoupon = coupon.trim().toUpperCase();
  const checkoutHref = trimmedCoupon
    ? `/checkout?coupon=${encodeURIComponent(trimmedCoupon)}`
    : "/checkout";
  const loginToCheckoutHref = `/login?next=${encodeURIComponent(checkoutHref)}`;
  const registerToCheckoutHref = `/register?next=${encodeURIComponent(checkoutHref)}`;

  function handleQtyChange(item: CartItem, nextQty: number) {
    const clamped = Math.min(20, Math.max(1, nextQty));
    const nextItems = updateQuantity(item.productId, item.size, item.color, clamped, {
      recordGuestEvent: !user,
    });
    if (user) {
      void syncReplace(nextItems, {
        action: "updated",
        productId: item.productId,
        quantity: clamped,
        size: item.size,
        color: item.color,
      });
    }
  }

  function handleRemove(item: CartItem) {
    const { nextItems, removed } = removeItem(item.productId, item.size, item.color, {
      recordGuestEvent: !user,
    });
    if (user && removed) {
      void syncReplace(nextItems, {
        action: "removed",
        productId: removed.productId,
        quantity: removed.quantity,
        size: removed.size,
        color: removed.color,
      });
    }
  }

  async function handleDirectWhatsAppOrder() {
    if (!cartItems.length || sendingWhatsApp) return;
    setOrderError("");
    if (!user) {
      window.location.href = loginToCheckoutHref;
      return;
    }

    setSendingWhatsApp(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setOrderError("Your session expired. Please sign in again to place your order.");
        setSendingWhatsApp(false);
        return;
      }

      const res = await fetch("/api/orders/whatsapp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cartItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            size: item.size,
            color: item.color,
          })),
          couponCode: trimmedCoupon || undefined,
          saveAddress: false,
          clearCart: true,
        }),
      });

      if (res.status === 401) {
        setOrderError("Please sign in to place an order on WhatsApp.");
        setSendingWhatsApp(false);
        return;
      }

      const data = (await res.json()) as { orderId?: string; error?: string };
      if (!res.ok || !data.orderId) {
        setOrderError(data.error || "Could not create your WhatsApp order right now. Please try again.");
        setSendingWhatsApp(false);
        return;
      }

      const whatsappUrl = buildWhatsAppOrderUrl({
        items: cartItems.map((item) => ({
          title: item.product!.title,
          slug: item.product!.slug,
          quantity: item.quantity,
          size: item.size,
          color: item.color,
          unitPrice: item.product!.price,
        })),
        subtotal,
        shipping,
        total,
        couponCode: trimmedCoupon || undefined,
        orderId: data.orderId,
        siteOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
      });

      clearCart();
      void refreshAccountCart();
      window.location.href = whatsappUrl;
    } catch {
      setOrderError("Network error while saving your order. Your bag has been kept safe — please try again.");
      setSendingWhatsApp(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] bg-[#f7f4ed] pt-28 text-[#171310] dark:bg-[#171310] dark:text-[#f7f4ed]">
        <section className="mx-auto max-w-[1480px] px-5 pb-[clamp(6rem,10vw,10rem)] pt-8 md:px-8 xl:px-10">
          <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-[#b98a3d]">The final edit</p>
          <div className="mt-4 flex items-end justify-between border-b border-[#281e16]/12 pb-9 dark:border-white/12">
            <h1 className="font-serif text-[clamp(2.8rem,8vw,8rem)] font-light leading-none tracking-[-0.045em]">
              Your bag.
            </h1>
            <div className="hidden items-center gap-4 pb-2 sm:flex">
              {user && syncStatus === "synced" && (
                <span className="text-[10px] uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
                  Saved to account
                </span>
              )}
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#716b63] lining-nums tabular-nums">
                {cartItems.reduce((sum, item) => sum + item.quantity, 0)}{" "}
                {cartItems.reduce((sum, item) => sum + item.quantity, 0) === 1 ? "piece" : "pieces"}
              </p>
            </div>
          </div>

          {mergeNotice && (
            <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-[#b98a3d]/35 bg-[#b98a3d]/10 px-5 py-4 text-sm text-[#5b441f] dark:text-[#e5c27a]">
              <div className="flex items-center gap-3">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{mergeNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setMergeNotice(null)}
                aria-label="Dismiss notice"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {!catalogLoaded && items.length > 0 ? (
            <div className="py-20 text-sm text-[#716b63]">Loading your saved bag…</div>
          ) : cartItems.length === 0 ? (
            <div className="py-[clamp(4rem,10vw,8rem)] text-center">
              <p className="font-serif text-[clamp(3rem,6vw,5.5rem)] font-light">Nothing chosen yet.</p>
              <p className="mx-auto mt-5 max-w-sm text-sm leading-7 text-[#716b63] dark:text-[#eee9de]/55">
                {user
                  ? "Your current bag is empty. Re-add items anytime from your previous cart history below."
                  : "Sign in to restore any items from your previous visits, or explore the collection."}
              </p>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/shop"
                  className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#241b16] px-7 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f7f4ed] dark:bg-[#f7f4ed] dark:text-[#171310]"
                >
                  Discover the collection <ArrowRight className="h-4 w-4" />
                </Link>
                {!user && !authLoading && (
                  <Link
                    href="/login?next=/cart"
                    className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#281e16]/20 px-7 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#171310] dark:border-white/20 dark:text-[#f7f4ed]"
                  >
                    <Lock className="h-3.5 w-3.5" /> Sign in to restore bag
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-10 grid gap-16 lg:grid-cols-[minmax(0,1fr)_400px]">
              <div className="divide-y divide-[#281e16]/12 dark:divide-white/12">
                {cartItems.map((item) => {
                  const key = `${item.productId}-${item.size}-${item.color}`;
                  return (
                    <article
                      key={key}
                      className="grid grid-cols-[92px_1fr] gap-4 py-6 first:pt-0 sm:grid-cols-[170px_1fr] sm:gap-8"
                    >
                      <Link
                        href={`/shop/${item.product!.slug}`}
                        className="relative aspect-[3/4] overflow-hidden rounded-[16px] bg-[#eee9de]"
                      >
                        {item.product!.images[0]?.url ? (
                          <Image
                            src={item.product!.images[0].url}
                            alt={item.product!.title}
                            fill
                            className="object-cover"
                            sizes="170px"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#9b722f]/60">
                            <Sparkles className="h-5 w-5" />
                          </div>
                        )}
                      </Link>
                      <div className="flex min-w-0 flex-col py-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-[#b98a3d]">
                              {item.product!.category}
                            </p>
                            <Link
                              href={`/shop/${item.product!.slug}`}
                              className="mt-2 block font-serif text-[clamp(1.6rem,3vw,2.5rem)] font-light leading-none"
                            >
                              {item.product!.title}
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemove(item)}
                            aria-label={`Remove ${item.product!.title}`}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#281e16]/10 text-[#716b63] hover:border-[#b98a3d] hover:text-[#b98a3d] dark:border-white/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-3 text-xs text-[#716b63] dark:text-[#eee9de]/55">
                          {item.color} · {item.size}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-5">
                          <div className="inline-flex items-center rounded-full border border-[#281e16]/14 px-1 dark:border-white/15">
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item, item.quantity - 1)}
                              disabled={item.quantity <= 1}
                              aria-label="Decrease quantity"
                              className="flex h-9 w-9 items-center justify-center disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold lining-nums tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item, item.quantity + 1)}
                              disabled={item.quantity >= Math.min(20, Math.max(1, item.product!.stock || 20))}
                              aria-label="Increase quantity"
                              className="flex h-9 w-9 items-center justify-center disabled:opacity-35"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-sm font-semibold lining-nums tabular-nums">
                            {formatCurrency(item.product!.price * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <aside className="lg:sticky lg:top-28 lg:self-start">
                <h2 className="font-serif text-4xl font-light">Order summary</h2>
                <dl className="mt-7 space-y-4 border-y border-[#281e16]/12 py-6 text-sm dark:border-white/12">
                  <div className="flex justify-between">
                    <dt className="text-[#716b63] dark:text-[#eee9de]/48">Subtotal</dt>
                    <dd className="lining-nums tabular-nums">{formatCurrency(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#716b63] dark:text-[#eee9de]/48">Insured shipping</dt>
                    <dd className="lining-nums tabular-nums">
                      {shipping === 0 ? "Complimentary" : formatCurrency(shipping)}
                    </dd>
                  </div>
                </dl>
                {shipping > 0 && (
                  <p className="mt-4 text-[11px] leading-5 text-[#9b722f] dark:text-[#e5c27a]">
                    Add {formatCurrency(15000 - subtotal)} more for complimentary delivery.
                  </p>
                )}
                <div className="mt-6 flex items-baseline justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Total</span>
                  <span className="font-serif text-3xl lining-nums tabular-nums">{formatCurrency(total)}</span>
                </div>
                <div className="mt-7 flex border-b border-[#281e16]/20 dark:border-white/20">
                  <input
                    value={coupon}
                    onChange={(event) => setCoupon(event.target.value)}
                    placeholder="Promo code (shared on WhatsApp)"
                    className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
                  />
                </div>

                {orderError && (
                  <p role="alert" className="mt-4 rounded-xl border border-red-900/15 bg-red-900/5 px-4 py-3 text-xs text-red-900 dark:text-red-200">
                    {orderError}
                  </p>
                )}

                {!authLoading && !user ? (
                  <div className="mt-7 space-y-3">
                    <div className="rounded-2xl border border-[#b98a3d]/30 bg-[#b98a3d]/8 px-4 py-3 text-xs leading-5 text-[#5b441f] dark:text-[#e5c27a]">
                      <p className="flex items-center gap-2 font-semibold uppercase tracking-[0.14em]">
                        <Lock className="h-3.5 w-3.5" /> Sign in required to checkout
                      </p>
                      <p className="mt-1">
                        Your current items stay saved and will be appended to any previous cart history on your account.
                      </p>
                    </div>
                    <Link
                      href={loginToCheckoutHref}
                      className="flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-[#241b16] text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f7f4ed] transition-colors hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
                    >
                      Sign in to checkout <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={registerToCheckoutHref}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#281e16]/20 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#171310] transition-colors hover:border-[#b98a3d] hover:text-[#9b722f] dark:border-white/20 dark:text-[#f7f4ed]"
                    >
                      Create account &amp; checkout
                    </Link>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDirectWhatsAppOrder()}
                      disabled={sendingWhatsApp || authLoading}
                      className="mt-7 flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-[#1f6f4a] text-[10px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#185a3b] disabled:opacity-60"
                    >
                      <MessageCircle className="h-4 w-4" />{" "}
                      {sendingWhatsApp ? "Opening WhatsApp…" : "Order on WhatsApp"}
                    </button>
                    <Link
                      href={checkoutHref}
                      className="mt-3 flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-[#281e16]/20 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#171310] transition-colors hover:border-[#b98a3d] hover:text-[#b98a3d] dark:border-white/20 dark:text-[#f7f4ed]"
                    >
                      Add delivery details &amp; order <ArrowRight className="h-4 w-4" />
                    </Link>
                  </>
                )}

                <p className="mt-5 flex items-center justify-center gap-2 text-[10px] text-[#716b63] dark:text-[#eee9de]/45">
                  <ShieldCheck className="h-4 w-4 text-[#b98a3d]" /> Confirm directly on WhatsApp · insured delivery
                </p>
              </aside>
            </div>
          )}

          {user && <CartHistorySection history={history} orders={orders} />}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

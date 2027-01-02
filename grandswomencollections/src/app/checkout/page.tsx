"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  MapPin,
  MessageCircle,
  PartyPopper,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { TURNSTILE_SITE_KEY, TurnstileWidget, type TurnstileHandle } from "@/components/site/turnstile-widget";
import { useCartStore } from "@/store/use-cart-store";
import { useCartSync } from "@/components/cart-sync-provider";
import { useAuth } from "@/components/auth-provider";
import { useCatalog } from "@/components/catalog-provider";
import { formatCurrency } from "@/lib/utils";
import { buildWhatsAppOrderUrl, calculateShipping } from "@/lib/whatsapp";
import type { Product } from "@/types";

const steps = [
  { id: "shipping", label: "Shipping", icon: Truck },
  { id: "address", label: "Address", icon: MapPin },
  { id: "confirm", label: "Payment", icon: CreditCard },
  { id: "success", label: "Done", icon: PartyPopper },
];

type RazorpayInstance = {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const initialAddress = { name: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "" };

function CheckoutContent() {
  const searchParams = useSearchParams();
  const initialCoupon = searchParams.get("coupon")?.trim().toUpperCase() ?? "";
  const checkoutNext = initialCoupon
    ? `/checkout?coupon=${encodeURIComponent(initialCoupon)}`
    : "/checkout";
  const { user, loading: authLoading } = useAuth();
  const { products } = useCatalog();
  const { items, profile, mergeNotice, clearCart, setMergeNotice } = useCartStore();
  const { getIdToken, refreshAccountCart } = useCartSync();
  const [currentStep, setCurrentStep] = useState(0);
  const [address, setAddress] = useState(initialAddress);
  const [prefilled, setPrefilled] = useState(false);
  const [couponCode, setCouponCode] = useState(initialCoupon);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [confirmedInvoiceNo, setConfirmedInvoiceNo] = useState<string | null>(null);
  const [paidOnline, setPaidOnline] = useState(false);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [payingOnline, setPayingOnline] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  useEffect(() => {
    if (!user || prefilled) return;
    if (profile?.defaultAddress) {
      setAddress({
        name: profile.defaultAddress.name || profile.displayName || user.displayName || "",
        phone: profile.defaultAddress.phone || profile.phone || "",
        line1: profile.defaultAddress.line1 || "",
        line2: profile.defaultAddress.line2 || "",
        city: profile.defaultAddress.city || "",
        state: profile.defaultAddress.state || "",
        postalCode: profile.defaultAddress.postalCode || "",
      });
      setPrefilled(true);
    } else if (profile || user.displayName) {
      setAddress((current) => ({
        ...current,
        name: current.name || profile?.displayName || user.displayName || "",
        phone: current.phone || profile?.phone || "",
      }));
      if (profile) setPrefilled(true);
    }
  }, [user, profile, prefilled]);

  const cartItems = items
    .map((item) => ({ ...item, product: products.find((product) => product.id === item.productId) }))
    .filter((item) => item.product);
  const subtotal = cartItems.reduce((sum, item) => sum + (item.product?.price ?? 0) * item.quantity, 0);
  const shipping = calculateShipping(subtotal);
  const total = subtotal + shipping;
  const addressIsValid =
    address.name.trim().length >= 1 &&
    /^\+?[0-9\s-]{10,18}$/.test(address.phone.trim()) &&
    address.line1.trim().length >= 3 &&
    address.city.trim().length >= 2 &&
    address.state.trim().length >= 2 &&
    /^[1-9][0-9]{5}$/.test(address.postalCode.trim());

  async function placeWhatsAppOrder() {
    if (!user) {
      setCheckoutError("Please sign in to place your order.");
      return;
    }
    if (!cartItems.length) {
      setCheckoutError("Your bag is empty.");
      return;
    }
    if (!addressIsValid) {
      setCurrentStep(1);
      setCheckoutError("Complete the delivery address before continuing.");
      return;
    }

    setIsSubmitting(true);
    setCheckoutError("");
    try {
      const token = await getIdToken();
      if (!token) {
        setCheckoutError("Your session expired. Please sign in again to place your order.");
        setIsSubmitting(false);
        return;
      }

      const trimmedCustomer = Object.fromEntries(
        Object.entries(address).map(([key, value]) => [key, value.trim()]),
      );

      const response = await fetch("/api/orders/whatsapp", {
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
          customer: trimmedCustomer,
          couponCode: couponCode.trim().toUpperCase() || undefined,
          saveAddress: true,
          clearCart: true,
          ...(turnstileToken ? { "cf-turnstile-response": turnstileToken } : {}),
        }),
      });

      if (response.status === 401) {
        setCheckoutError("Please sign in again to complete your WhatsApp order.");
        setIsSubmitting(false);
        return;
      }

      const data = (await response.json()) as {
        orderId?: string;
        subtotalInr?: number;
        shippingInr?: number;
        totalInr?: number;
        error?: string;
      };

      if (!response.ok || !data.orderId) {
        setCheckoutError(data.error || "Unable to save your order right now. Please try again.");
        turnstileRef.current?.reset();
        setIsSubmitting(false);
        return;
      }

      const url = buildWhatsAppOrderUrl({
        items: cartItems.map((item) => ({
          title: item.product!.title,
          slug: item.product!.slug,
          quantity: item.quantity,
          size: item.size,
          color: item.color,
          unitPrice: item.product!.price,
        })),
        subtotal: data.subtotalInr ?? subtotal,
        shipping: data.shippingInr ?? shipping,
        total: data.totalInr ?? total,
        couponCode: couponCode.trim().toUpperCase() || undefined,
        customer: address,
        orderId: data.orderId,
        siteOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
      });

      setConfirmedOrderId(data.orderId);
      setWhatsappUrl(url);
      clearCart();
      void refreshAccountCart();
      setCurrentStep(3);
      setIsSubmitting(false);

      window.location.href = url;
    } catch {
      setCheckoutError("Network error while saving your order. Your bag is still intact — please retry.");
      turnstileRef.current?.reset();
      setIsSubmitting(false);
    }
  }

  async function payWithRazorpay() {
    if (!user) {
      setCheckoutError("Please sign in to pay online.");
      return;
    }
    if (!cartItems.length) {
      setCheckoutError("Your bag is empty.");
      return;
    }
    if (!addressIsValid) {
      setCurrentStep(1);
      setCheckoutError("Complete the delivery address before continuing.");
      return;
    }

    setPayingOnline(true);
    setCheckoutError("");
    try {
      const token = await getIdToken();
      if (!token) {
        setCheckoutError("Your session expired. Please sign in again.");
        setPayingOnline(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setCheckoutError("Could not load Razorpay Checkout. Check your connection or use Order on WhatsApp.");
        setPayingOnline(false);
        return;
      }

      const trimmedCustomer = Object.fromEntries(
        Object.entries(address).map(([key, value]) => [key, value.trim()]),
      );

      const res = await fetch("/api/razorpay/order", {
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
          customer: trimmedCustomer,
          couponCode: couponCode.trim().toUpperCase() || undefined,
          saveAddress: true,
          ...(turnstileToken ? { "cf-turnstile-response": turnstileToken } : {}),
        }),
      });

      const orderData = (await res.json()) as {
        orderId?: string;
        razorpayOrderId?: string;
        keyId?: string;
        amountPaise?: number;
        currency?: string;
        prefill?: { name?: string; email?: string; contact?: string };
        error?: string;
      };

      if (!res.ok || !orderData.orderId || !orderData.razorpayOrderId || !orderData.keyId) {
        setCheckoutError(orderData.error || "Online payment is unavailable right now. Please order on WhatsApp.");
        turnstileRef.current?.reset();
        setPayingOnline(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || "INR",
        name: "Grand Women's Collections",
        description: `Order #${orderData.orderId}`,
        order_id: orderData.razorpayOrderId,
        prefill: orderData.prefill,
        theme: { color: "#9a7230" },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyToken = (await getIdToken()) || token;
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${verifyToken}`,
              },
              body: JSON.stringify({
                orderId: orderData.orderId,
                ...resp,
              }),
            });
            const verifyData = (await verifyRes.json()) as {
              verified?: boolean;
              invoiceNumber?: string;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData.verified) {
              setCheckoutError(
                verifyData.error || "Payment captured but verification delayed. Check Your Orders shortly.",
              );
              setPayingOnline(false);
              return;
            }
            setConfirmedOrderId(orderData.orderId ?? null);
            setConfirmedInvoiceNo(verifyData.invoiceNumber ?? null);
            setPaidOnline(true);
            clearCart();
            void refreshAccountCart();
            setCurrentStep(3);
            setPayingOnline(false);
          } catch {
            setCheckoutError("Payment succeeded — please refresh Your Orders in a moment to view your invoice.");
            setPayingOnline(false);
          }
        },
        modal: {
          ondismiss: () => {
            setCheckoutError("Payment cancelled. Your bag is still saved — you can retry or order on WhatsApp.");
            turnstileRef.current?.reset();
            setPayingOnline(false);
          },
        },
      });

      rzp.on("payment.failed", (resp) => {
        setCheckoutError(resp.error?.description || "Payment failed or was cancelled. Your bag is still saved.");
        turnstileRef.current?.reset();
        setPayingOnline(false);
      });
      rzp.open();
    } catch {
      setCheckoutError("Network error while starting Razorpay checkout. Your bag is safe — please retry.");
      turnstileRef.current?.reset();
      setPayingOnline(false);
    }
  }

  async function downloadConfirmedInvoice() {
    if (!confirmedOrderId) return;
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`/api/orders/${encodeURIComponent(confirmedOrderId)}/invoice`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GWC-Invoice-${(confirmedInvoiceNo || confirmedOrderId).replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <section className="mx-auto max-w-[1320px] px-5 pb-[clamp(6rem,10vw,10rem)] pt-8 md:px-8">
      <div className="max-w-3xl">
        <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-[#b98a3d]">Secure checkout</span>
        <h1 className="mt-4 font-serif text-[clamp(2.8rem,8vw,8rem)] font-light leading-[0.86] tracking-[-0.045em]">
          Make it yours.
        </h1>
      </div>

      {mergeNotice && (
        <div className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-[#b98a3d]/35 bg-[#b98a3d]/10 px-5 py-4 text-sm text-[#5b441f] dark:text-[#e5c27a]">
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

      {authLoading ? (
        <div className="mt-12 border-t border-[#281e16]/12 py-20 text-sm text-[#716b63] dark:border-white/12">
          Checking your account…
        </div>
      ) : !user ? (
        <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div className="rounded-[28px] border border-[#281e16]/12 bg-white/75 p-8 shadow-[0_24px_60px_-30px_rgba(36,27,22,0.18)] backdrop-blur-xl sm:p-12 dark:border-white/12 dark:bg-white/[0.04]">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/35 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
              <Lock className="h-5 w-5" />
            </span>
            <h2 className="mt-6 font-serif text-[clamp(2.2rem,4vw,3.4rem)] font-light leading-tight">
              Sign in to complete checkout.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-[#5b5248] dark:text-[#eee9de]/68">
              An account is required to place an order on WhatsApp. As soon as you sign in, any items currently in your bag will be merged and appended with your previous saved bag and order history.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={`/login?next=${encodeURIComponent(checkoutNext)}`}
                className="inline-flex min-h-[52px] items-center gap-3 rounded-full bg-[#241b16] px-8 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f7f4ed] hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
              >
                Sign in &amp; continue <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/register?next=${encodeURIComponent(checkoutNext)}`}
                className="inline-flex min-h-[52px] items-center rounded-full border border-[#281e16]/20 px-8 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#171310] hover:border-[#b98a3d] hover:text-[#9b722f] dark:border-white/20 dark:text-[#f7f4ed]"
              >
                Create account
              </Link>
            </div>
            <p className="mt-6 text-xs text-[#716b63] dark:text-[#eee9de]/50">
              Supports Continue with Google and Email/Password. Your bag stays safely saved while you sign in.
            </p>
          </div>
          <OrderSummary cartItems={cartItems} subtotal={subtotal} shipping={shipping} total={total} />
        </div>
      ) : (
        <>
          <div className="mt-10 flex items-center gap-1 overflow-x-auto border-y border-[#281e16]/12 py-4 dark:border-white/12">
            {steps.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div
                  className={`flex min-h-10 items-center gap-2 rounded-full px-4 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                    index <= currentStep
                      ? "bg-[#241b16] text-[#f7f4ed] dark:bg-[#f7f4ed] dark:text-[#171310]"
                      : "text-[#716b63]"
                  }`}
                >
                  {index < currentStep ? <Check className="h-3.5 w-3.5" /> : <step.icon className="h-3.5 w-3.5" />}
                  <span className="hidden sm:block">{step.label}</span>
                </div>
                {index < steps.length - 1 && (
                  <div className={`mx-2 h-px w-8 ${index < currentStep ? "bg-[#b98a3d]" : "bg-black/10 dark:bg-white/10"}`} />
                )}
              </div>
            ))}
          </div>

          <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_380px]">
            <div className="border-t border-[#281e16]/12 pt-8 dark:border-white/12 md:pt-10">
              <AnimatePresence mode="wait">
                {currentStep === 0 && (
                  <Step key="shipping">
                    <h2 className="font-serif text-4xl font-light">Shipping method</h2>
                    <div className="mt-6 flex items-center justify-between rounded-xl border border-[#b98a3d] bg-[#b98a3d]/5 p-5">
                      <div className="flex items-center gap-3.5">
                        <div className="h-4 w-4 rounded-full border-[5px] border-[#b98a3d]" />
                        <div>
                          <p className="text-sm font-semibold">Insured Standard Delivery</p>
                          <p className="text-xs text-[#716b63]">5–7 business days · Free above ₹15,000</p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#b98a3d] lining-nums tabular-nums">
                        {shipping === 0 ? "Complimentary" : formatCurrency(shipping)}
                      </span>
                    </div>
                    <p className="mt-5 text-xs text-[#716b63]">
                      Ordering as <span className="font-medium text-[#171310] dark:text-[#f7f4ed]">{user.email || user.displayName}</span>. This order will be saved to your account history.
                    </p>
                  </Step>
                )}
                {currentStep === 1 && (
                  <Step key="address">
                    <h2 className="font-serif text-4xl font-light">Delivery address</h2>
                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      {([
                        ["name", "Full Name"],
                        ["phone", "Phone Number"],
                        ["line1", "Address Line 1"],
                        ["line2", "Address Line 2 (Optional)"],
                        ["city", "City"],
                        ["state", "State"],
                        ["postalCode", "Pincode"],
                      ] as const).map(([key, label]) => (
                        <div key={key} className={key === "line1" || key === "line2" ? "sm:col-span-2" : ""}>
                          <label htmlFor={`checkout-${key}`} className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#716b63]">
                            {label}
                          </label>
                          <input
                            id={`checkout-${key}`}
                            required={key !== "line2"}
                            value={address[key]}
                            onChange={(event) => setAddress((current) => ({ ...current, [key]: event.target.value }))}
                            autoComplete={
                              key === "name"
                                ? "name"
                                : key === "phone"
                                  ? "tel"
                                  : key === "postalCode"
                                    ? "postal-code"
                                    : key === "line1"
                                      ? "address-line1"
                                      : key === "line2"
                                        ? "address-line2"
                                        : key === "city"
                                          ? "address-level2"
                                          : "address-level1"
                            }
                            inputMode={key === "phone" || key === "postalCode" ? "numeric" : undefined}
                            className="w-full rounded-lg border border-[#281e16]/14 bg-transparent px-4 py-3.5 text-base outline-none focus:border-[#b98a3d] dark:border-white/15"
                          />
                        </div>
                      ))}
                      <div className="sm:col-span-2">
                        <label htmlFor="checkout-coupon" className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#716b63]">
                          Promo Code (Optional)
                        </label>
                        <input
                          id="checkout-coupon"
                          value={couponCode}
                          onChange={(event) => setCouponCode(event.target.value)}
                          placeholder="Will be included in your WhatsApp message"
                          className="w-full rounded-lg border border-[#281e16]/14 bg-transparent px-4 py-3.5 text-base outline-none focus:border-[#b98a3d] dark:border-white/15"
                        />
                      </div>
                    </div>
                  </Step>
                )}
                {currentStep === 2 && (
                  <Step key="confirm">
                    <h2 className="font-serif text-4xl font-light">Choose how to complete your order</h2>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-[#716b63]">
                      Pay securely online via Razorpay (UPI, Cards, NetBanking) with instant automated invoice generation — or send your order directly on WhatsApp for personal styling confirmation.
                    </p>
                    {TURNSTILE_SITE_KEY && (
                      <TurnstileWidget
                        ref={turnstileRef}
                        action="checkout"
                        onToken={setTurnstileToken}
                        className="mt-5"
                      />
                    )}
                    <div className="mt-7 grid gap-4 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={payingOnline || isSubmitting || !cartItems.length}
                        onClick={() => void payWithRazorpay()}
                        className="flex min-h-16 flex-col items-start justify-center rounded-2xl border border-[#b98a3d] bg-[#241b16] px-6 py-4 text-left text-[#f7f4ed] transition hover:bg-[#9b722f] disabled:opacity-50 dark:bg-[#f7f4ed] dark:text-[#171310]"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
                          <CreditCard className="h-4 w-4" />
                          {payingOnline ? "Opening Razorpay…" : "Pay Online (Razorpay)"}
                        </span>
                        <span className="mt-1 text-[11px] opacity-75">
                          UPI · Cards · Instant Invoice PDF
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={payingOnline || isSubmitting || !cartItems.length}
                        onClick={() => void placeWhatsAppOrder()}
                        className="flex min-h-16 flex-col items-start justify-center rounded-2xl border border-[#1f6f4a] bg-[#1f6f4a] px-6 py-4 text-left text-white transition hover:bg-[#185a3b] disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
                          <MessageCircle className="h-4 w-4" />
                          {isSubmitting ? "Opening WhatsApp…" : "Order on WhatsApp"}
                        </span>
                        <span className="mt-1 text-[11px] opacity-85">
                          Confirm availability · Pay UPI / COD
                        </span>
                      </button>
                    </div>
                  </Step>
                )}
                {currentStep === 3 && (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, transform: "scale(.97)" }}
                    animate={{ opacity: 1, transform: "scale(1)" }}
                    className="py-10 text-center"
                  >
                    <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-700/10 text-emerald-700">
                      {paidOnline ? <Check className="h-10 w-10" /> : <MessageCircle className="h-10 w-10" />}
                    </div>
                    <h2 className="mt-6 font-serif text-4xl">
                      {paidOnline ? "Order Confirmed." : "Opening WhatsApp."}
                    </h2>
                    <p className="mt-3 text-sm text-[#716b63]">
                      {confirmedInvoiceNo && (
                        <>
                          Invoice{" "}
                          <span className="font-semibold text-[#171310] dark:text-[#f7f4ed]">{confirmedInvoiceNo}</span>{" "}
                          is ready.{" "}
                        </>
                      )}
                      {confirmedOrderId && (
                        <>
                          Order reference:{" "}
                          <span className="font-semibold text-[#171310] dark:text-[#f7f4ed]">{confirmedOrderId}</span>.{" "}
                        </>
                      )}
                      {paidOnline
                        ? "You can download your invoice PDF or track dispatch status anytime."
                        : "It is saved under your account orders and cart history. If WhatsApp did not open automatically, tap below."}
                    </p>
                    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                      {paidOnline && confirmedOrderId && (
                        <button
                          type="button"
                          onClick={() => void downloadConfirmedInvoice()}
                          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#241b16] px-7 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#f7f4ed] hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
                        >
                          <Download className="h-4 w-4" /> Download Invoice PDF
                        </button>
                      )}
                      {!paidOnline && whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#1f6f4a] px-8 text-[10px] font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#185a3b]"
                        >
                          Open WhatsApp <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {confirmedOrderId && (
                        <Link
                          href={`/track?orderId=${encodeURIComponent(confirmedOrderId)}`}
                          className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#281e16]/20 px-7 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#171310] dark:border-white/20 dark:text-[#f7f4ed]"
                        >
                          <Truck className="h-3.5 w-3.5" /> Track Order
                        </Link>
                      )}
                      <Link
                        href="/orders"
                        className="inline-flex min-h-12 items-center rounded-full border border-[#281e16]/20 px-7 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#171310] dark:border-white/20 dark:text-[#f7f4ed]"
                      >
                        View Orders
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {checkoutError && (
                <div role="alert" className="mt-7 border-y border-red-900/15 bg-red-900/5 px-4 py-4 text-sm text-red-900 dark:text-red-200">
                  {checkoutError}
                </div>
              )}
              {currentStep < 3 && (
                <div className="mt-10 flex items-center justify-between border-t border-black/5 pt-6 dark:border-white/10">
                  {currentStep > 0 ? (
                    <button
                      onClick={() => {
                        setCheckoutError("");
                        setCurrentStep((step) => step - 1);
                      }}
                      className="flex min-h-11 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#716b63]"
                    >
                      <ArrowLeft className="h-4 w-4" /> Previous
                    </button>
                  ) : (
                    <div />
                  )}
                  {currentStep < 2 ? (
                    <button
                      disabled={isSubmitting || !cartItems.length || (currentStep === 1 && !addressIsValid)}
                      onClick={() => {
                        setCheckoutError("");
                        setCurrentStep((step) => Math.min(step + 1, 2));
                      }}
                      className="flex min-h-14 items-center gap-3 rounded-full bg-[#241b16] px-8 text-[9px] font-semibold uppercase tracking-[0.2em] text-white hover:bg-[#b98a3d] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#f7f4ed] dark:text-[#171310]"
                    >
                      Continue <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <div />
                  )}
                </div>
              )}
            </div>
            <OrderSummary cartItems={cartItems} subtotal={subtotal} shipping={shipping} total={total} />
          </div>
        </>
      )}
    </section>
  );
}

export default function CheckoutPage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f7f4ed] pt-28 text-[#171310] dark:bg-[#171310] dark:text-[#f7f4ed]">
        <Suspense fallback={<div className="mx-auto max-w-[1320px] px-5 py-20 text-sm text-[#716b63]">Loading checkout…</div>}>
          <CheckoutContent />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

function Step({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, transform: "translateX(16px)" }}
      animate={{ opacity: 1, transform: "translateX(0)" }}
      exit={{ opacity: 0, transform: "translateX(-12px)" }}
    >
      {children}
    </motion.div>
  );
}

function OrderSummary({
  cartItems,
  subtotal,
  shipping,
  total,
}: {
  cartItems: Array<{ productId: string; size: string; color: string; quantity: number; product: Product | undefined }>;
  subtotal: number;
  shipping: number;
  total: number;
}) {
  return (
    <aside className="lg:sticky lg:top-[100px] lg:self-start">
      <div className="border-y border-[#281e16]/12 py-7 dark:border-white/12">
        <h3 className="font-serif text-3xl font-light">Your selection</h3>
        <div className="mt-6 space-y-4">
          {cartItems.length ? (
            cartItems.map((item) => (
              <div key={`${item.productId}-${item.size}-${item.color}`} className="flex items-center gap-4">
                <div className="relative h-16 w-14 overflow-hidden rounded-xl bg-[#e6dfd1]">
                  {item.product!.images[0]?.url && (
                    <Image src={item.product!.images[0].url} alt={item.product!.title} fill className="object-cover" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold">{item.product!.title}</p>
                  <p className="text-xs text-[#716b63]">
                    {item.color} · {item.size} · Qty: {item.quantity}
                  </p>
                </div>
                <p className="text-sm font-semibold text-[#b98a3d] lining-nums tabular-nums">
                  {formatCurrency(item.product!.price * item.quantity)}
                </p>
              </div>
            ))
          ) : (
            <p className="text-sm text-[#716b63]">Your bag is empty.</p>
          )}
        </div>
        <div className="my-6 border-t border-black/5 dark:border-white/10" />
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-[#716b63]">Subtotal</span>
            <span className="lining-nums tabular-nums">{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#716b63]">Shipping</span>
            <span className="lining-nums tabular-nums">
              {shipping === 0 ? "Complimentary" : formatCurrency(shipping)}
            </span>
          </div>
          <div className="flex justify-between border-t border-black/5 pt-2 font-semibold dark:border-white/10">
            <span>Total</span>
            <span className="lining-nums tabular-nums">{formatCurrency(total)}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

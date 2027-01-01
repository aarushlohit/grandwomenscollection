"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X,
} from "lucide-react";
import {
  COURIER_PRESETS,
  ORDER_STATUS_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  getPaymentBadgeClass,
  getPaymentStatusLabel,
  type BoutiqueOrderStatus,
  type BoutiquePaymentStatus,
  type OrderRefundRecord,
  type OrderTrackingInfo,
} from "@/lib/order-tracking";
import { RazorpayPaymentsPanel } from "@/components/admin/razorpay-payments-panel";
import { formatCurrency } from "@/lib/utils";

interface AdminOrderRecord {
  id: string;
  userId: string;
  customerEmail: string;
  invoiceNumber?: string;
  channel: string;
  status: string;
  paymentStatus: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  amountPaise: number;
  subtotalPaise: number;
  shippingPaise: number;
  refundedAmountPaise: number;
  refunds: OrderRefundRecord[];
  couponCode: string | null;
  items: Array<{
    productId?: string;
    title: string;
    quantity: number;
    size: string;
    color: string;
    pricePaise: number;
    lineTotalPaise: number;
  }>;
  shippingAddress: {
    name?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  } | null;
  tracking: OrderTrackingInfo;
  createdAt: string;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function OrdersPanel() {
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"orders" | "razorpay">("orders");

  // Modal state
  const [selected, setSelected] = useState<AdminOrderRecord | null>(null);
  const [editStatus, setEditStatus] = useState<BoutiqueOrderStatus>("confirmed");
  const [editPaymentStatus, setEditPaymentStatus] = useState<BoutiquePaymentStatus>("paid");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [estimatedDelivery, setEstimatedDelivery] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Refund state
  const [refundAmountInr, setRefundAmountInr] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundSpeed, setRefundSpeed] = useState<"normal" | "optimum">("normal");
  const [manualRefund, setManualRefund] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalSuccess, setModalSuccess] = useState("");

  async function loadOrders() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      const data = (await res.json()) as { orders?: AdminOrderRecord[]; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not load orders.");
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setError("Network error while loading orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, []);

  function openOrder(order: AdminOrderRecord) {
    setSelected(order);
    setEditStatus(order.status as BoutiqueOrderStatus);
    setEditPaymentStatus(order.paymentStatus as BoutiquePaymentStatus);
    setCourierName(order.tracking.courierName || "");
    setTrackingNumber(order.tracking.trackingNumber || "");
    setTrackingUrl(order.tracking.trackingUrl || "");
    setEstimatedDelivery(order.tracking.estimatedDelivery || "");
    setNote("");
    const remainingInr = Math.max(0, (order.amountPaise - order.refundedAmountPaise) / 100);
    setRefundAmountInr(remainingInr > 0 ? String(remainingInr) : "");
    setRefundReason("");
    setRefundSpeed("normal");
    setManualRefund(!order.razorpayPaymentId);
    setModalError("");
    setModalSuccess("");
  }

  async function saveTrackingUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setModalError("");
    setModalSuccess("");
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          paymentStatus: editPaymentStatus,
          courierName: courierName.trim(),
          trackingNumber: trackingNumber.trim(),
          trackingUrl: trackingUrl.trim(),
          estimatedDelivery: estimatedDelivery.trim(),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      });
      const data = (await res.json()) as { order?: AdminOrderRecord; error?: string };
      if (!res.ok || !data.order) {
        setModalError(data.error || "Could not update order.");
        return;
      }
      setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
      setSelected(data.order);
      setNote("");
      setModalSuccess("Order tracking updated and saved.");
      setFeedback(`Updated order ${data.order.invoiceNumber || data.order.id}`);
    } catch {
      setModalError("Network error while updating order.");
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const parsedAmount = Number(refundAmountInr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setModalError("Enter a valid positive refund amount.");
      return;
    }
    if (refundReason.trim().length < 3) {
      setModalError("Enter a short refund reason (min 3 characters).");
      return;
    }
    const modeLabel = selected.razorpayPaymentId && !manualRefund ? "via Razorpay" : "as a manual refund record";
    if (
      !window.confirm(
        `Issue refund of INR ${parsedAmount.toFixed(2)} ${modeLabel} for order ${selected.invoiceNumber || selected.id}?`,
      )
    ) {
      return;
    }

    setRefunding(true);
    setModalError("");
    setModalSuccess("");
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(selected.id)}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountInr: parsedAmount,
          reason: refundReason.trim(),
          speed: refundSpeed,
          manualOnly: manualRefund || !selected.razorpayPaymentId,
        }),
      });
      const data = (await res.json()) as { order?: AdminOrderRecord; refund?: OrderRefundRecord; error?: string };
      if (!res.ok || !data.order) {
        setModalError(data.error || "Refund could not be issued.");
        return;
      }
      setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
      setSelected(data.order);
      setEditStatus(data.order.status as BoutiqueOrderStatus);
      setEditPaymentStatus(data.order.paymentStatus as BoutiquePaymentStatus);
      const nextRemaining = Math.max(0, (data.order.amountPaise - data.order.refundedAmountPaise) / 100);
      setRefundAmountInr(nextRemaining > 0 ? String(nextRemaining) : "");
      setRefundReason("");
      setModalSuccess(`Refund ${data.refund?.id ?? ""} recorded cleanly.`);
      setFeedback(`Refund issued for ${data.order.invoiceNumber || data.order.id}`);
    } catch {
      setModalError("Network error while issuing refund.");
    } finally {
      setRefunding(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (!q) return true;
      return [
        order.id,
        order.invoiceNumber ?? "",
        order.customerEmail,
        order.shippingAddress?.name ?? "",
        order.shippingAddress?.phone ?? "",
        order.tracking.trackingNumber ?? "",
        order.tracking.courierName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [orders, query, statusFilter]);

  const stats = useMemo(() => {
    const paid = orders.filter((o) => o.paymentStatus === "paid").length;
    const pending = orders.filter(
      (o) => o.status === "whatsapp_pending" || o.status === "pending_payment",
    ).length;
    const shippedOrDelivered = orders.filter(
      (o) => o.status === "shipped" || o.status === "delivered",
    ).length;
    const refundedPaise = orders.reduce((sum, o) => sum + (o.refundedAmountPaise || 0), 0);
    return { total: orders.length, paid, pending, shippedOrDelivered, refundedPaise };
  }, [orders]);

  const remainingRefundableInr = selected
    ? Math.max(0, (selected.amountPaise - selected.refundedAmountPaise) / 100)
    : 0;

  function buildCustomerWhatsAppHref(order: AdminOrderRecord): string {
    const digits = (order.shippingAddress?.phone ?? "").replace(/\D/g, "");
    const target = digits.length === 10 ? `91${digits}` : digits;
    const lines = [
      `Hello ${order.shippingAddress?.name || "there"}! Update on your Grand Women's Collections order (${order.invoiceNumber || order.id}):`,
      `Status: ${getOrderStatusLabel(order.status)}`,
    ];
    if (order.tracking.courierName) lines.push(`Courier: ${order.tracking.courierName}`);
    if (order.tracking.trackingNumber) lines.push(`Tracking No: ${order.tracking.trackingNumber}`);
    if (order.tracking.trackingUrl) lines.push(`Courier Link: ${order.tracking.trackingUrl}`);
    lines.push(`Track anytime: https://gwcdesigns.in/track?orderId=${encodeURIComponent(order.id)}`);
    return `https://wa.me/${target}?text=${encodeURIComponent(lines.join("\n"))}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-light text-[#1f1a15] sm:text-4xl">
            Orders, Tracking &amp; Refunds
          </h1>
          <p className="mt-1 text-sm text-[#6b6054]">
            Update courier tracking, mark WhatsApp orders paid for invoices, and issue full or partial refunds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1f1a15]/15 bg-white px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#1f1a15] hover:border-[#9a7230]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { label: "Total Orders", value: String(stats.total) },
          { label: "Paid", value: String(stats.paid) },
          { label: "Pending", value: String(stats.pending) },
          { label: "Shipped / Delivered", value: String(stats.shippedOrDelivered) },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[#e6dfd1] bg-white p-4 sm:p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9a7230]">
              {card.label}
            </p>
            <p className="mt-2 font-serif text-3xl font-light lining-nums tabular-nums text-[#1f1a15]">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#e6dfd1] pb-3">
        <button
          type="button"
          onClick={() => setViewMode("orders")}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            viewMode === "orders"
              ? "bg-[#241b16] text-[#f7f4ed]"
              : "border border-[#e6dfd1] bg-white text-[#5b5248] hover:border-[#9a7230]"
          }`}
        >
          Website Orders ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode("razorpay")}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            viewMode === "razorpay"
              ? "bg-[#241b16] text-[#f7f4ed]"
              : "border border-[#e6dfd1] bg-white text-[#5b5248] hover:border-[#9a7230]"
          }`}
        >
          Razorpay Payments &amp; Emergency Refunds
        </button>
      </div>

      {viewMode === "razorpay" ? (
        <RazorpayPaymentsPanel onRefunded={() => void loadOrders()} />
      ) : (
      <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a7c6c]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ID, invoice #, customer, phone, AWB…"
            className="h-11 w-full rounded-xl border border-[#e6dfd1] bg-white pl-10 pr-4 text-base outline-none focus:border-[#9a7230] sm:text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-xl border border-[#e6dfd1] bg-white px-3.5 text-sm outline-none focus:border-[#9a7230]"
        >
          <option value="all">All statuses</option>
          {ORDER_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#e6dfd1] bg-white py-16 text-sm text-[#6b6054]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading orders…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#e6dfd1] bg-white p-10 text-center">
          <Package className="mx-auto h-8 w-8 text-[#9a7230]" />
          <p className="mt-3 text-sm font-medium text-[#1f1a15]">No matching orders found.</p>
          <p className="mt-1 text-xs text-[#6b6054]">
            Customer WhatsApp and Razorpay orders appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-[#e6dfd1] bg-white p-4 transition hover:border-[#9a7230]/50 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#1f1a15]">
                      {order.invoiceNumber || order.id}
                    </p>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${getOrderStatusBadgeClass(order.status)}`}
                    >
                      {getOrderStatusLabel(order.status)}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${getPaymentBadgeClass(order.paymentStatus)}`}
                    >
                      {getPaymentStatusLabel(order.paymentStatus)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6b6054]">
                    {order.shippingAddress?.name || "Customer"} ·{" "}
                    {order.shippingAddress?.phone || order.customerEmail || "No contact"} ·{" "}
                    {formatDate(order.createdAt)} · {order.channel === "razorpay" ? "Razorpay" : "WhatsApp"}
                  </p>
                  {order.tracking.trackingNumber && (
                    <p className="mt-1 text-xs text-[#4f463c]">
                      <Truck className="mr-1 inline h-3.5 w-3.5 text-[#9a7230]" />
                      {order.tracking.courierName || "Courier"} ·{" "}
                      <span className="font-mono">{order.tracking.trackingNumber}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <p className="mr-2 font-serif text-xl lining-nums tabular-nums text-[#1f1a15]">
                    {formatCurrency(Math.round(order.amountPaise / 100))}
                  </p>
                  <a
                    href={`/api/orders/${encodeURIComponent(order.id)}/invoice`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e6dfd1] px-3 text-xs font-medium text-[#1f1a15] hover:border-[#9a7230]"
                  >
                    <Download className="h-3.5 w-3.5" /> Invoice
                  </a>
                  <button
                    type="button"
                    onClick={() => openOrder(order)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#241b16] px-3.5 text-xs font-semibold text-[#f7f4ed] hover:bg-[#9a7230]"
                  >
                    Manage
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[#faf7f1] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#e6dfd1] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9a7230]">
                  {selected.invoiceNumber || `Order #${selected.id}`}
                </p>
                <h2 className="mt-1 font-serif text-2xl font-light text-[#1f1a15]">
                  {selected.shippingAddress?.name || "Customer Order"}
                </h2>
                <p className="mt-0.5 text-xs text-[#6b6054]">
                  {selected.shippingAddress?.phone} {selected.customerEmail ? `· ${selected.customerEmail}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close modal"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6dfd1] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {modalError}
              </div>
            )}
            {modalSuccess && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {modalSuccess}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <a
                href={`/api/orders/${encodeURIComponent(selected.id)}/invoice`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e6dfd1] bg-white px-4 text-xs font-semibold text-[#1f1a15] hover:border-[#9a7230]"
              >
                <Download className="h-4 w-4" /> Download Invoice PDF
              </a>
              <a
                href={`/track?orderId=${encodeURIComponent(selected.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e6dfd1] bg-white px-4 text-xs font-semibold text-[#1f1a15] hover:border-[#9a7230]"
              >
                <ExternalLink className="h-4 w-4" /> Public Track View
              </a>
              {selected.shippingAddress?.phone && (
                <a
                  href={buildCustomerWhatsAppHref(selected)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#1f6f4a] px-4 text-xs font-semibold text-white hover:bg-[#185a3b]"
                >
                  <MessageCircle className="h-4 w-4" /> Notify on WhatsApp
                </a>
              )}
            </div>

            <form onSubmit={(e) => void saveTrackingUpdate(e)} className="mt-6 space-y-4 rounded-2xl border border-[#e6dfd1] bg-white p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#9a7230]">
                <Truck className="h-4 w-4" /> Update Status &amp; Tracking
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Order Status</span>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as BoutiqueOrderStatus)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-sm outline-none focus:border-[#9a7230]"
                  >
                    {ORDER_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Payment Status</span>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as BoutiquePaymentStatus)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-sm outline-none focus:border-[#9a7230]"
                  >
                    {PAYMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Courier Partner</span>
                  <input
                    list="gwc-courier-presets"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="e.g. DTDC, Blue Dart"
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
                  />
                  <datalist id="gwc-courier-presets">
                    {COURIER_PRESETS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Tracking / AWB Number</span>
                  <input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Enter AWB number"
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] px-3 font-mono text-base outline-none focus:border-[#9a7230] sm:text-sm"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Courier Tracking URL (https://)</span>
                  <input
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://www.dtdc.in/trace.asp"
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Estimated Delivery</span>
                  <input
                    value={estimatedDelivery}
                    onChange={(e) => setEstimatedDelivery(e.target.value)}
                    placeholder="e.g. 08 Jan 2027"
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#6b6054]">Customer Timeline Note</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Dispatched from Pondicherry"
                    className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#241b16] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#f7f4ed] hover:bg-[#9a7230] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Tracking Update
              </button>
            </form>

            <form onSubmit={(e) => void handleIssueRefund(e)} className="mt-5 space-y-4 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-rose-800">
                  <RotateCcw className="h-4 w-4" /> Refunds
                </h3>
                <span className="text-xs font-medium text-rose-900">
                  Remaining refundable: {formatCurrency(remainingRefundableInr)}
                </span>
              </div>

              {selected.refunds.length > 0 && (
                <ul className="space-y-1.5 rounded-xl border border-rose-200/70 bg-white p-3 text-xs text-[#4f463c]">
                  {selected.refunds.map((ref) => (
                    <li key={ref.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        <strong>{formatCurrency(Math.round(ref.amountPaise / 100))}</strong> · {ref.reason} ({ref.status})
                      </span>
                      <span className="font-mono text-[11px] text-[#7c6f60]">{ref.id}</span>
                    </li>
                  ))}
                </ul>
              )}

              {remainingRefundableInr > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#6b6054]">Amount (INR)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      max={remainingRefundableInr}
                      required
                      value={refundAmountInr}
                      onChange={(e) => setRefundAmountInr(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-base outline-none focus:border-rose-500 sm:text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#6b6054]">Refund Speed</span>
                    <select
                      value={refundSpeed}
                      onChange={(e) => setRefundSpeed(e.target.value as "normal" | "optimum")}
                      disabled={!selected.razorpayPaymentId || manualRefund}
                      className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-sm outline-none disabled:opacity-50"
                    >
                      <option value="normal">Normal (5–7 days, free)</option>
                      <option value="optimum">Instant / Optimum</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[11px] font-semibold text-[#6b6054]">Reason</span>
                    <input
                      required
                      minLength={3}
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="e.g. Customer cancelled before dispatch / damaged item"
                      className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-base outline-none focus:border-rose-500 sm:text-sm"
                    />
                  </label>
                  {selected.razorpayPaymentId && (
                    <label className="flex items-center gap-2 text-xs text-[#4f463c] sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={manualRefund}
                        onChange={(e) => setManualRefund(e.target.checked)}
                      />
                      Record refund manually (without calling Razorpay API)
                    </label>
                  )}
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={refunding}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-700 px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-rose-800 disabled:opacity-60"
                    >
                      {refunding && <Loader2 className="h-4 w-4 animate-spin" />}
                      {selected.razorpayPaymentId && !manualRefund
                        ? "Issue Razorpay Refund"
                        : "Record Manual Refund"}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

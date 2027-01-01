import { FieldValue } from "firebase-admin/firestore";
import { after } from "next/server";
import { getAdminDb } from "@/lib/server/firebase-admin";

function runPostResponse(task: () => Promise<unknown>): void {
  try {
    after(async () => {
      await task();
    });
  } catch {
    // Fallback outside Next.js request lifecycle (e.g., unit tests).
    void task();
  }
}
import { appendCartHistory, saveCustomerCart, type CartHistoryItemSnapshot } from "@/lib/server/cart-store";
import {
  buildOrderEmailHtml,
  buildOrderEmailText,
  sendTransactionalEmailWithFallback,
} from "@/lib/server/email";
import { generateInvoicePdf } from "@/lib/server/invoice-pdf";
import {
  formatInvoiceNumberFromSeq,
  getOrderStatusLabel,
  type BoutiqueOrderStatus,
  type BoutiquePaymentStatus,
  type OrderRefundRecord,
  type OrderTrackingEvent,
  type OrderTrackingInfo,
} from "@/lib/order-tracking";
import { formatCurrency } from "@/lib/utils";
import type { ProductColor, ProductSize } from "@/types";

export interface NormalizedOrderRecord {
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
    slug?: string;
    image?: string;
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
  paidAt?: string;
  updatedAt: string;
}

function toIso(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function normalizeOrderDoc(id: string, data: Record<string, unknown>): NormalizedOrderRecord {
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const rawTracking = (data.tracking && typeof data.tracking === "object"
    ? data.tracking
    : {}) as Record<string, unknown>;
  const rawEvents = Array.isArray(rawTracking.events) ? rawTracking.events : [];
  const rawRefunds = Array.isArray(data.refunds) ? data.refunds : [];
  const createdAt = toIso(data.createdAt);

  const courierName =
    typeof rawTracking.courierName === "string"
      ? rawTracking.courierName
      : typeof data.carrier === "string"
        ? data.carrier
        : undefined;
  const trackingNumber =
    typeof rawTracking.trackingNumber === "string"
      ? rawTracking.trackingNumber
      : typeof data.trackingNumber === "string"
        ? data.trackingNumber
        : undefined;
  const trackingUrl = typeof rawTracking.trackingUrl === "string" ? rawTracking.trackingUrl : undefined;
  const estimatedDelivery =
    typeof rawTracking.estimatedDelivery === "string" ? rawTracking.estimatedDelivery : undefined;

  const events: OrderTrackingEvent[] =
    rawEvents.length > 0
      ? rawEvents
          .filter((ev): ev is Record<string, unknown> => Boolean(ev && typeof ev === "object"))
          .map((ev) => ({
            status: typeof ev.status === "string" ? ev.status : "updated",
            title: typeof ev.title === "string" ? ev.title : "Order update",
            ...(typeof ev.note === "string" && ev.note ? { note: ev.note } : {}),
            at: toIso(ev.at),
          }))
      : [
          {
            status: typeof data.status === "string" ? data.status : "whatsapp_pending",
            title:
              data.channel === "razorpay"
                ? "Order created"
                : "Order placed via WhatsApp",
            at: createdAt,
          },
        ];

  return {
    id,
    userId: typeof data.userId === "string" ? data.userId : "",
    customerEmail: typeof data.customerEmail === "string" ? data.customerEmail : "",
    ...(typeof data.invoiceNumber === "string" && data.invoiceNumber
      ? { invoiceNumber: data.invoiceNumber }
      : {}),
    channel: typeof data.channel === "string" ? data.channel : "whatsapp",
    status: typeof data.status === "string" ? data.status : "whatsapp_pending",
    paymentStatus: typeof data.paymentStatus === "string" ? data.paymentStatus : "manual_whatsapp",
    ...(typeof data.razorpayOrderId === "string" ? { razorpayOrderId: data.razorpayOrderId } : {}),
    ...(typeof data.razorpayPaymentId === "string" ? { razorpayPaymentId: data.razorpayPaymentId } : {}),
    amountPaise: typeof data.amountPaise === "number" ? data.amountPaise : 0,
    subtotalPaise: typeof data.subtotalPaise === "number" ? data.subtotalPaise : 0,
    shippingPaise: typeof data.shippingPaise === "number" ? data.shippingPaise : 0,
    refundedAmountPaise:
      typeof data.refundedAmountPaise === "number" ? data.refundedAmountPaise : 0,
    refunds: rawRefunds
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map((r) => ({
        id: typeof r.id === "string" ? r.id : "ref",
        ...(typeof r.razorpayRefundId === "string" ? { razorpayRefundId: r.razorpayRefundId } : {}),
        amountPaise: typeof r.amountPaise === "number" ? r.amountPaise : 0,
        reason: typeof r.reason === "string" ? r.reason : "Refund issued",
        status: (typeof r.status === "string" ? r.status : "processed") as OrderRefundRecord["status"],
        createdAt: toIso(r.createdAt),
        ...(typeof r.createdBy === "string" ? { createdBy: r.createdBy } : {}),
      })),
    couponCode: typeof data.couponCode === "string" ? data.couponCode : null,
    items: rawItems.map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      return {
        ...(typeof item.productId === "string" ? { productId: item.productId } : {}),
        title: typeof item.title === "string" ? item.title : "Curated piece",
        ...(typeof item.slug === "string" ? { slug: item.slug } : {}),
        ...(typeof item.image === "string" ? { image: item.image } : {}),
        quantity: typeof item.quantity === "number" ? item.quantity : 1,
        size: typeof item.size === "string" ? item.size : "Free Size",
        color: typeof item.color === "string" ? item.color : "Gold",
        pricePaise: typeof item.pricePaise === "number" ? item.pricePaise : 0,
        lineTotalPaise: typeof item.lineTotalPaise === "number" ? item.lineTotalPaise : 0,
      };
    }),
    shippingAddress:
      data.shippingAddress && typeof data.shippingAddress === "object"
        ? (data.shippingAddress as NormalizedOrderRecord["shippingAddress"])
        : null,
    tracking: {
      ...(courierName ? { courierName } : {}),
      ...(trackingNumber ? { trackingNumber } : {}),
      ...(trackingUrl ? { trackingUrl } : {}),
      ...(estimatedDelivery ? { estimatedDelivery } : {}),
      events,
    },
    createdAt,
    ...(data.paidAt ? { paidAt: toIso(data.paidAt) } : {}),
    updatedAt: toIso(data.updatedAt ?? data.createdAt),
  };
}

/**
 * Atomically marks a Razorpay order as paid inside a Firestore transaction,
 * allocates a sequential GST invoice number once, logs cartHistory, clears the cart,
 * and optionally sends a Resend email with the PDF invoice attached.
 */
export async function finalizePaidOrder(params: {
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId: string;
  clearCustomerCart?: boolean;
}): Promise<{ order: NormalizedOrderRecord; newlyPaid: boolean }> {
  const db = getAdminDb();
  if (!db) throw new Error("Firestore admin credentials are not configured.");

  const orderRef = db.collection("orders").doc(params.orderId);
  const counterRef = db.collection("counters").doc("invoice");

  const txResult = await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new Error("Order not found.");
    }
    const existing = orderSnap.data() as Record<string, unknown>;
    if (
      existing.paymentStatus === "paid" ||
      existing.paymentStatus === "refunded" ||
      existing.paymentStatus === "partially_refunded"
    ) {
      return { order: normalizeOrderDoc(orderSnap.id, existing), newlyPaid: false };
    }

    let invoiceNumber = typeof existing.invoiceNumber === "string" ? existing.invoiceNumber : "";
    if (!invoiceNumber) {
      const counterSnap = await tx.get(counterRef);
      const lastSeq =
        counterSnap.exists && typeof counterSnap.data()?.seq === "number"
          ? (counterSnap.data()?.seq as number)
          : 0;
      const nextSeq = lastSeq + 1;
      invoiceNumber = formatInvoiceNumberFromSeq(nextSeq);
      tx.set(counterRef, { seq: nextSeq, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }

    const nowIso = new Date().toISOString();
    const existingTracking = (existing.tracking && typeof existing.tracking === "object"
      ? existing.tracking
      : {}) as Record<string, unknown>;
    const existingEvents = Array.isArray(existingTracking.events)
      ? (existingTracking.events as OrderTrackingEvent[])
      : [];
    const nextEvents: OrderTrackingEvent[] = [
      ...existingEvents,
      {
        status: "confirmed",
        title: "Payment received & order confirmed",
        note: `Invoice ${invoiceNumber} issued (${params.razorpayPaymentId})`,
        at: nowIso,
      },
    ];

    const updates = {
      paymentStatus: "paid",
      status: existing.status === "pending_payment" || existing.status === "whatsapp_pending" ? "confirmed" : existing.status,
      razorpayPaymentId: params.razorpayPaymentId,
      ...(params.razorpayOrderId ? { razorpayOrderId: params.razorpayOrderId } : {}),
      invoiceNumber,
      paidAt: nowIso,
      tracking: {
        ...existingTracking,
        events: nextEvents,
      },
      updatedAt: FieldValue.serverTimestamp(),
    };

    tx.set(orderRef, updates, { merge: true });
    const merged = { ...existing, ...updates };
    return { order: normalizeOrderDoc(orderSnap.id, merged), newlyPaid: true };
  });

  if (txResult.newlyPaid && txResult.order.userId) {
    const snapshots: CartHistoryItemSnapshot[] = txResult.order.items.map((item) => ({
      productId: item.productId ?? "item",
      title: item.title,
      slug: item.slug ?? "",
      image: item.image ?? "",
      unitPrice: Math.round(item.pricePaise / 100),
      quantity: item.quantity,
      size: item.size as ProductSize,
      color: item.color as ProductColor,
    }));

    await Promise.allSettled([
      appendCartHistory(txResult.order.userId, {
        action: "checkout_initiated",
        items: snapshots,
        orderId: txResult.order.id,
        totalInr: Math.round(txResult.order.amountPaise / 100),
        note: `Paid online · Invoice ${txResult.order.invoiceNumber ?? txResult.order.id}`,
      }),
      params.clearCustomerCart !== false
        ? saveCustomerCart(txResult.order.userId, [])
        : Promise.resolve([]),
    ]);

    // Run post-response via Next.js `after()` so Vercel doesn't freeze before email/draft writes complete.
    if (txResult.order.customerEmail) {
      runPostResponse(() => sendInvoiceEmailSafe(txResult.order));
    }
  }

  return txResult;
}

async function sendInvoiceEmailSafe(order: NormalizedOrderRecord): Promise<void> {
  try {
    const pdfBytes = await generateInvoicePdf(order);
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://gwcdesigns.in";
    const emailInput = {
      heading: "Your order is confirmed",
      customerName: order.shippingAddress?.name || "Valued Customer",
      orderId: order.id,
      invoiceNumber: order.invoiceNumber,
      totalFormatted: formatCurrency(Math.round(order.amountPaise / 100)),
      summaryLine:
        "Thank you for your payment. Your receipt/invoice PDF is attached to this email, and you can track your order anytime using the link below.",
      siteUrl,
    };
    await sendTransactionalEmailWithFallback({
      orderId: order.id,
      invoiceNumber: order.invoiceNumber,
      kind: "invoice",
      to: order.customerEmail,
      subject: `Order Confirmed — ${order.invoiceNumber || order.id} | Grand Women's Collections`,
      html: buildOrderEmailHtml(emailInput),
      text: buildOrderEmailText(emailInput),
      idempotencyKey: `invoice-${order.id}-${order.invoiceNumber || "na"}`,
      attachments: [
        {
          filename: `GWC-Invoice-${(order.invoiceNumber || order.id).replaceAll("/", "-")}.pdf`,
          contentBase64: Buffer.from(pdfBytes).toString("base64"),
        },
      ],
    });
  } catch (err) {
    console.warn("[order-service] Invoice email skipped:", err);
  }
}

export async function findOrderByRazorpayOrderId(
  razorpayOrderId: string,
): Promise<NormalizedOrderRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db
    .collection("orders")
    .where("razorpayOrderId", "==", razorpayOrderId)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return normalizeOrderDoc(doc.id, doc.data() as Record<string, unknown>);
}

export async function readAllOrdersForAdmin(limitCount = 100): Promise<NormalizedOrderRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const snap = await db
    .collection("orders")
    .orderBy("createdAt", "desc")
    .limit(Math.min(200, Math.max(1, limitCount)))
    .get();
  return snap.docs.map((doc) => normalizeOrderDoc(doc.id, doc.data() as Record<string, unknown>));
}

export async function updateOrderTrackingAdmin(params: {
  orderId: string;
  status?: BoutiqueOrderStatus;
  paymentStatus?: BoutiquePaymentStatus;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  estimatedDelivery?: string;
  note?: string;
  actorEmail: string;
}): Promise<NormalizedOrderRecord> {
  const db = getAdminDb();
  if (!db) throw new Error("Firestore admin credentials are not configured.");

  const orderRef = db.collection("orders").doc(params.orderId);
  const counterRef = db.collection("counters").doc("invoice");

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw new Error("Order not found.");
    const existing = snap.data() as Record<string, unknown>;
    const existingTracking = (existing.tracking && typeof existing.tracking === "object"
      ? existing.tracking
      : {}) as Record<string, unknown>;
    const existingEvents = Array.isArray(existingTracking.events)
      ? (existingTracking.events as OrderTrackingEvent[])
      : [];

    let invoiceNumber = typeof existing.invoiceNumber === "string" ? existing.invoiceNumber : "";
    if (params.paymentStatus === "paid" && !invoiceNumber) {
      const counterSnap = await tx.get(counterRef);
      const lastSeq =
        counterSnap.exists && typeof counterSnap.data()?.seq === "number"
          ? (counterSnap.data()?.seq as number)
          : 0;
      invoiceNumber = formatInvoiceNumberFromSeq(lastSeq + 1);
      tx.set(counterRef, { seq: lastSeq + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }

    const nextStatus = params.status ?? (typeof existing.status === "string" ? existing.status : "confirmed");
    const nextPaymentStatus =
      params.paymentStatus ??
      (typeof existing.paymentStatus === "string" ? existing.paymentStatus : "manual_whatsapp");

    const nextTracking = {
      ...existingTracking,
      ...(params.courierName !== undefined ? { courierName: params.courierName } : {}),
      ...(params.trackingNumber !== undefined ? { trackingNumber: params.trackingNumber } : {}),
      ...(params.trackingUrl !== undefined ? { trackingUrl: params.trackingUrl } : {}),
      ...(params.estimatedDelivery !== undefined
        ? { estimatedDelivery: params.estimatedDelivery }
        : {}),
    };

    const statusChanged = params.status !== undefined && params.status !== existing.status;
    const trackingChanged =
      (params.trackingNumber !== undefined && params.trackingNumber !== existingTracking.trackingNumber) ||
      (params.courierName !== undefined && params.courierName !== existingTracking.courierName);
    const shouldAppendEvent = statusChanged || trackingChanged || Boolean(params.note?.trim());

    const nextEvents: OrderTrackingEvent[] = shouldAppendEvent
      ? [
          ...existingEvents,
          {
            status: nextStatus,
            title: statusChanged
              ? getOrderStatusLabel(nextStatus)
              : trackingChanged
                ? "Tracking details updated"
                : "Order update",
            ...(params.note?.trim()
              ? { note: params.note.trim().slice(0, 280) }
              : trackingChanged && params.trackingNumber
                ? {
                    note: `${params.courierName || "Courier"} · ${params.trackingNumber}`,
                  }
                : {}),
            at: new Date().toISOString(),
          },
        ].slice(-40)
      : existingEvents;

    const patch: Record<string, unknown> = {
      status: nextStatus,
      paymentStatus: nextPaymentStatus,
      ...(invoiceNumber ? { invoiceNumber } : {}),
      ...(params.paymentStatus === "paid" && !existing.paidAt ? { paidAt: new Date().toISOString() } : {}),
      tracking: {
        ...nextTracking,
        events: nextEvents,
      },
      // Mirror top-level legacy fields for compatibility
      ...(params.courierName !== undefined ? { carrier: params.courierName } : {}),
      ...(params.trackingNumber !== undefined ? { trackingNumber: params.trackingNumber } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      lastUpdatedBy: params.actorEmail,
    };

    tx.set(orderRef, patch, { merge: true });
    return normalizeOrderDoc(snap.id, { ...existing, ...patch });
  });

  // Optional tracking email notification when shipped/delivered or note added.
  if (
    updated.customerEmail &&
    (params.status === "shipped" || params.status === "delivered" || params.trackingNumber)
  ) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://gwcdesigns.in";
    const summaryParts = [`Your order status is now "${getOrderStatusLabel(updated.status)}".`];
    if (updated.tracking.courierName || updated.tracking.trackingNumber) {
      summaryParts.push(
        `Courier: ${updated.tracking.courierName || "Partner"} | Tracking No: ${updated.tracking.trackingNumber || "Pending"}`,
      );
    }
    if (params.note?.trim()) summaryParts.push(params.note.trim());
    const emailInput = {
      heading: getOrderStatusLabel(updated.status),
      customerName: updated.shippingAddress?.name || "Valued Customer",
      orderId: updated.id,
      invoiceNumber: updated.invoiceNumber,
      totalFormatted: formatCurrency(Math.round(updated.amountPaise / 100)),
      summaryLine: summaryParts.join(" "),
      siteUrl,
    };
    runPostResponse(() =>
      sendTransactionalEmailWithFallback({
        orderId: updated.id,
        invoiceNumber: updated.invoiceNumber,
        kind: "tracking",
        to: updated.customerEmail,
        subject: `Order Update: ${getOrderStatusLabel(updated.status)} — ${updated.invoiceNumber || updated.id}`,
        html: buildOrderEmailHtml(emailInput),
        text: buildOrderEmailText(emailInput),
        idempotencyKey: `tracking-${updated.id}-${updated.status}-${updated.tracking.trackingNumber || "none"}`,
      }),
    );
  }

  return updated;
}

export async function recordRefundInFirestore(params: {
  orderId: string;
  refund: OrderRefundRecord;
  markCancelledOnFull?: boolean;
}): Promise<NormalizedOrderRecord> {
  const db = getAdminDb();
  if (!db) throw new Error("Firestore admin credentials are not configured.");
  const orderRef = db.collection("orders").doc(params.orderId);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw new Error("Order not found.");
    const existing = snap.data() as Record<string, unknown>;
    const existingRefunds = Array.isArray(existing.refunds)
      ? (existing.refunds as OrderRefundRecord[])
      : [];

    // Idempotency guard for webhook retries with same razorpayRefundId.
    if (
      params.refund.razorpayRefundId &&
      existingRefunds.some((r) => r.razorpayRefundId === params.refund.razorpayRefundId)
    ) {
      const mergedRefunds = existingRefunds.map((r) =>
        r.razorpayRefundId === params.refund.razorpayRefundId
          ? { ...r, status: params.refund.status }
          : r,
      );
      tx.set(orderRef, { refunds: mergedRefunds, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return normalizeOrderDoc(snap.id, { ...existing, refunds: mergedRefunds });
    }

    const totalPaise = typeof existing.amountPaise === "number" ? existing.amountPaise : 0;
    const prevRefunded =
      typeof existing.refundedAmountPaise === "number" ? existing.refundedAmountPaise : 0;
    const nextRefunded = Math.min(totalPaise, prevRefunded + params.refund.amountPaise);
    const isFull = totalPaise > 0 && nextRefunded >= totalPaise;

    const existingTracking = (existing.tracking && typeof existing.tracking === "object"
      ? existing.tracking
      : {}) as Record<string, unknown>;
    const existingEvents = Array.isArray(existingTracking.events)
      ? (existingTracking.events as OrderTrackingEvent[])
      : [];
    const nextEvents: OrderTrackingEvent[] = [
      ...existingEvents,
      {
        status: isFull ? "refunded" : String(existing.status ?? "confirmed"),
        title: isFull ? "Full refund issued" : "Partial refund issued",
        note: `${formatCurrency(Math.round(params.refund.amountPaise / 100))} · ${params.refund.reason}`.slice(
          0,
          280,
        ),
        at: params.refund.createdAt,
      },
    ].slice(-40);

    const patch: Record<string, unknown> = {
      refunds: [...existingRefunds, params.refund],
      refundedAmountPaise: nextRefunded,
      paymentStatus: isFull ? "refunded" : "partially_refunded",
      ...(isFull && params.markCancelledOnFull !== false ? { status: "refunded" } : {}),
      tracking: { ...existingTracking, events: nextEvents },
      updatedAt: FieldValue.serverTimestamp(),
    };
    tx.set(orderRef, patch, { merge: true });
    return normalizeOrderDoc(snap.id, { ...existing, ...patch });
  });

  if (updated.customerEmail) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://gwcdesigns.in";
    const emailInput = {
      heading: "Refund Initiated",
      customerName: updated.shippingAddress?.name || "Valued Customer",
      orderId: updated.id,
      invoiceNumber: updated.invoiceNumber,
      totalFormatted: formatCurrency(Math.round(params.refund.amountPaise / 100)),
      summaryLine: `A refund of ${formatCurrency(Math.round(params.refund.amountPaise / 100))} has been recorded for your order (${params.refund.reason}). Bank/UPI settlements typically reflect within 5–7 business days.`,
      siteUrl,
    };
    runPostResponse(() =>
      sendTransactionalEmailWithFallback({
        orderId: updated.id,
        invoiceNumber: updated.invoiceNumber,
        kind: "refund",
        to: updated.customerEmail,
        subject: `Refund Update — ${updated.invoiceNumber || updated.id} | Grand Women's Collections`,
        html: buildOrderEmailHtml(emailInput),
        text: buildOrderEmailText(emailInput),
        idempotencyKey: `refund-${updated.id}-${params.refund.id}`,
      }),
    );
  }

  return updated;
}

export async function lookupPublicOrderTracking(
  orderRefInput: string,
  contactInput: string,
): Promise<{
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
} | null> {
  const db = getAdminDb();
  if (!db) return null;
  const trimmedRef = orderRefInput.trim();
  const normalizedContact = contactInput.trim().toLowerCase();
  const digitsContact = contactInput.replace(/\D/g, "").slice(-10);

  let order: NormalizedOrderRecord | null = null;
  if (/^[a-zA-Z0-9_-]{4,128}$/.test(trimmedRef)) {
    const snap = await db.collection("orders").doc(trimmedRef).get();
    if (snap.exists) {
      order = normalizeOrderDoc(snap.id, snap.data() as Record<string, unknown>);
    }
  }
  if (!order) {
    const invSnap = await db
      .collection("orders")
      .where("invoiceNumber", "==", trimmedRef.toUpperCase())
      .limit(1)
      .get();
    if (!invSnap.empty) {
      const doc = invSnap.docs[0];
      order = normalizeOrderDoc(doc.id, doc.data() as Record<string, unknown>);
    }
  }
  if (!order) return null;

  // Verify customer email OR last 10 digits of phone to prevent ID enumeration leaks.
  const emailMatch =
    Boolean(order.customerEmail) && order.customerEmail.trim().toLowerCase() === normalizedContact;
  const orderPhoneDigits = (order.shippingAddress?.phone ?? "").replace(/\D/g, "").slice(-10);
  const phoneMatch = digitsContact.length === 10 && orderPhoneDigits === digitsContact;
  if (!emailMatch && !phoneMatch) return null;

  return {
    id: order.id,
    ...(order.invoiceNumber ? { invoiceNumber: order.invoiceNumber } : {}),
    status: order.status,
    paymentStatus: order.paymentStatus,
    channel: order.channel,
    amountPaise: order.amountPaise,
    refundedAmountPaise: order.refundedAmountPaise,
    cityState: [order.shippingAddress?.city, order.shippingAddress?.state].filter(Boolean).join(", "),
    items: order.items.map((item) => ({
      title: item.title,
      quantity: item.quantity,
      size: item.size,
      color: item.color,
    })),
    tracking: order.tracking,
    createdAt: order.createdAt,
  };
}

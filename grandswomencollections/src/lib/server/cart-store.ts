import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getProductsByIds } from "@/lib/server/catalog-store";
import type { VerifiedCustomer } from "@/lib/server/customer-auth";
import type { Product, ProductColor, ProductSize } from "@/types";

export interface StoredCartItem {
  productId: string;
  quantity: number;
  size: ProductSize;
  color: ProductColor;
}

export interface CartHistoryItemSnapshot {
  productId: string;
  title: string;
  slug: string;
  image: string;
  unitPrice: number;
  quantity: number;
  size: ProductSize;
  color: ProductColor;
}

export type CartHistoryAction =
  | "added"
  | "updated"
  | "removed"
  | "merged"
  | "checkout_initiated"
  | "cleared";

export interface CartHistoryEntry {
  id: string;
  action: CartHistoryAction;
  items: CartHistoryItemSnapshot[];
  note?: string;
  orderId?: string | null;
  totalInr?: number;
  createdAt: string;
}

export interface SavedDeliveryAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface CustomerProfileData {
  displayName: string;
  email: string;
  phone: string;
  defaultAddress: SavedDeliveryAddress | null;
}

export interface CustomerOrderSummary {
  id: string;
  invoiceNumber?: string;
  status: string;
  paymentStatus: string;
  channel: string;
  razorpayPaymentId?: string;
  amountPaise: number;
  subtotalPaise: number;
  shippingPaise: number;
  refundedAmountPaise: number;
  refunds: Array<{
    id: string;
    razorpayRefundId?: string;
    amountPaise: number;
    reason: string;
    status: string;
    createdAt: string;
  }>;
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
  shippingAddress: Partial<SavedDeliveryAddress> | null;
  trackingNumber?: string;
  carrier?: string;
  tracking?: {
    courierName?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    estimatedDelivery?: string;
    events: Array<{
      status: string;
      title: string;
      note?: string;
      at: string;
    }>;
  };
  createdAt: string;
  paidAt?: string;
}

export const MAX_CART_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 20;
const MAX_HISTORY_READ = 40;
const MAX_ORDERS_READ = 30;

export function cartVariantKey(item: Pick<StoredCartItem, "productId" | "size" | "color">): string {
  return `${item.productId}::${item.size}::${item.color}`;
}

export function sanitizeCartItems(raw: unknown): StoredCartItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: StoredCartItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const productId = typeof item.productId === "string" ? item.productId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) continue;
    const qtyRaw = typeof item.quantity === "number" ? Math.round(item.quantity) : 1;
    const quantity = Math.min(MAX_ITEM_QUANTITY, Math.max(1, Number.isFinite(qtyRaw) ? qtyRaw : 1));
    const size = (typeof item.size === "string" ? item.size.trim().slice(0, 32) : "Free Size") as ProductSize;
    const color = (typeof item.color === "string" ? item.color.trim().slice(0, 40) : "Gold") as ProductColor;
    valid.push({ productId, quantity, size, color });
    if (valid.length >= MAX_CART_ITEMS) break;
  }
  return valid;
}

/**
 * Merges incoming guest/new items onto the user's previously saved cart.
 * Existing items are preserved; matching (productId, size, color) variants sum quantities
 * (clamped to MAX_ITEM_QUANTITY), and distinct items are appended.
 */
export function mergeCartItems(
  previousItems: StoredCartItem[],
  incomingItems: StoredCartItem[],
): { items: StoredCartItem[]; previousCount: number; appendedCount: number } {
  const map = new Map<string, StoredCartItem>();
  for (const prev of previousItems) {
    const key = cartVariantKey(prev);
    const existing = map.get(key);
    if (existing) {
      existing.quantity = Math.min(MAX_ITEM_QUANTITY, existing.quantity + prev.quantity);
    } else {
      map.set(key, { ...prev });
    }
  }

  const previousCount = map.size;
  let appendedCount = 0;

  for (const next of incomingItems) {
    const key = cartVariantKey(next);
    const existing = map.get(key);
    if (existing) {
      const updatedQty = Math.min(MAX_ITEM_QUANTITY, existing.quantity + next.quantity);
      if (updatedQty !== existing.quantity) {
        appendedCount += 1;
      }
      existing.quantity = updatedQty;
    } else if (map.size < MAX_CART_ITEMS) {
      map.set(key, { ...next });
      appendedCount += 1;
    }
  }

  return {
    items: Array.from(map.values()),
    previousCount,
    appendedCount,
  };
}

function toIsoString(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function enrichCartSnapshots(
  items: StoredCartItem[],
  preloadedProducts?: Map<string, Product>,
): Promise<CartHistoryItemSnapshot[]> {
  if (items.length === 0) return [];
  const productMap = preloadedProducts ?? (await getProductsByIds(items.map((item) => item.productId)));
  return items.map((item) => {
    const product = productMap.get(item.productId);
    return {
      productId: item.productId,
      title: product?.title ?? "Curated piece",
      slug: product?.slug ?? "",
      image: product?.images[0]?.url ?? "",
      unitPrice: product?.price ?? 0,
      quantity: item.quantity,
      size: item.size,
      color: item.color,
    };
  });
}

export async function readCustomerCart(uid: string): Promise<StoredCartItem[]> {
  const db = getAdminDb();
  if (!db) return [];
  const snap = await db.collection("carts").doc(uid).get();
  if (!snap.exists) return [];
  return sanitizeCartItems(snap.data()?.items);
}

export async function saveCustomerCart(uid: string, items: StoredCartItem[]): Promise<StoredCartItem[]> {
  const db = getAdminDb();
  if (!db) throw new Error("Firestore admin credentials are not configured.");
  const sanitized = sanitizeCartItems(items);
  await db.collection("carts").doc(uid).set({
    items: sanitized,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return sanitized;
}

export async function appendCartHistory(
  uid: string,
  entry: {
    action: CartHistoryAction;
    items: CartHistoryItemSnapshot[];
    note?: string;
    orderId?: string | null;
    totalInr?: number;
  },
): Promise<CartHistoryEntry | null> {
  const db = getAdminDb();
  if (!db) return null;
  if (entry.items.length === 0 && entry.action !== "cleared") return null;
  const trimmedItems = entry.items.slice(0, MAX_CART_ITEMS);
  const note = entry.note?.slice(0, 240);
  const ref = await db.collection("users").doc(uid).collection("cartHistory").add({
    action: entry.action,
    items: trimmedItems,
    ...(note ? { note } : {}),
    ...(entry.orderId ? { orderId: entry.orderId } : {}),
    ...(typeof entry.totalInr === "number" ? { totalInr: entry.totalInr } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });
  return {
    id: ref.id,
    action: entry.action,
    items: trimmedItems,
    ...(note ? { note } : {}),
    ...(entry.orderId ? { orderId: entry.orderId } : {}),
    ...(typeof entry.totalInr === "number" ? { totalInr: entry.totalInr } : {}),
    createdAt: new Date().toISOString(),
  };
}

export async function readCustomerCartHistory(uid: string): Promise<CartHistoryEntry[]> {
  const db = getAdminDb();
  if (!db) return [];
  try {
    const snap = await db
      .collection("users")
      .doc(uid)
      .collection("cartHistory")
      .orderBy("createdAt", "desc")
      .limit(MAX_HISTORY_READ)
      .get();

    return snap.docs.map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      return {
        id: doc.id,
        action: (typeof data.action === "string" ? data.action : "updated") as CartHistoryAction,
        items: Array.isArray(data.items) ? (data.items as CartHistoryItemSnapshot[]) : [],
        ...(typeof data.note === "string" ? { note: data.note } : {}),
        ...(typeof data.orderId === "string" ? { orderId: data.orderId } : {}),
        ...(typeof data.totalInr === "number" ? { totalInr: data.totalInr } : {}),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (err) {
    console.error("[cart-store] Failed to read cartHistory:", err);
    return [];
  }
}

export async function readCustomerOrders(uid: string): Promise<CustomerOrderSummary[]> {
  const db = getAdminDb();
  if (!db) return [];
  try {
    const snap = await db
      .collection("orders")
      .where("userId", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(MAX_ORDERS_READ)
      .get();

    return snap.docs.map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      const rawItems = Array.isArray(data.items) ? data.items : [];
      const rawTracking = (data.tracking && typeof data.tracking === "object"
        ? data.tracking
        : {}) as Record<string, unknown>;
      const rawEvents = Array.isArray(rawTracking.events) ? rawTracking.events : [];
      const rawRefunds = Array.isArray(data.refunds) ? data.refunds : [];
      const createdAt = toIsoString(data.createdAt);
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
      const trackingUrl =
        typeof rawTracking.trackingUrl === "string" ? rawTracking.trackingUrl : undefined;
      const estimatedDelivery =
        typeof rawTracking.estimatedDelivery === "string"
          ? rawTracking.estimatedDelivery
          : undefined;
      return {
        id: doc.id,
        ...(typeof data.invoiceNumber === "string" && data.invoiceNumber
          ? { invoiceNumber: data.invoiceNumber }
          : {}),
        status: typeof data.status === "string" ? data.status : "whatsapp_pending",
        paymentStatus: typeof data.paymentStatus === "string" ? data.paymentStatus : "manual_whatsapp",
        channel: typeof data.channel === "string" ? data.channel : "whatsapp",
        ...(typeof data.razorpayPaymentId === "string"
          ? { razorpayPaymentId: data.razorpayPaymentId }
          : {}),
        amountPaise: typeof data.amountPaise === "number" ? data.amountPaise : 0,
        subtotalPaise: typeof data.subtotalPaise === "number" ? data.subtotalPaise : 0,
        shippingPaise: typeof data.shippingPaise === "number" ? data.shippingPaise : 0,
        refundedAmountPaise:
          typeof data.refundedAmountPaise === "number" ? data.refundedAmountPaise : 0,
        refunds: rawRefunds
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
          .map((r) => ({
            id: typeof r.id === "string" ? r.id : "ref",
            ...(typeof r.razorpayRefundId === "string"
              ? { razorpayRefundId: r.razorpayRefundId }
              : {}),
            amountPaise: typeof r.amountPaise === "number" ? r.amountPaise : 0,
            reason: typeof r.reason === "string" ? r.reason : "Refund issued",
            status: typeof r.status === "string" ? r.status : "processed",
            createdAt: toIsoString(r.createdAt),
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
            ? (data.shippingAddress as Partial<SavedDeliveryAddress>)
            : null,
        ...(trackingNumber ? { trackingNumber } : {}),
        ...(courierName ? { carrier: courierName } : {}),
        tracking: {
          ...(courierName ? { courierName } : {}),
          ...(trackingNumber ? { trackingNumber } : {}),
          ...(trackingUrl ? { trackingUrl } : {}),
          ...(estimatedDelivery ? { estimatedDelivery } : {}),
          events:
            rawEvents.length > 0
              ? rawEvents
                  .filter((ev): ev is Record<string, unknown> => Boolean(ev && typeof ev === "object"))
                  .map((ev) => ({
                    status: typeof ev.status === "string" ? ev.status : "updated",
                    title: typeof ev.title === "string" ? ev.title : "Order update",
                    ...(typeof ev.note === "string" && ev.note ? { note: ev.note } : {}),
                    at: toIsoString(ev.at),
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
                ],
        },
        createdAt,
        ...(data.paidAt ? { paidAt: toIsoString(data.paidAt) } : {}),
      };
    });
  } catch (err) {
    console.error("[cart-store] Failed to read customer orders:", err);
    return [];
  }
}

export async function ensureUserProfile(
  customer: VerifiedCustomer,
  patch?: {
    displayName?: string;
    phone?: string;
    defaultAddress?: SavedDeliveryAddress;
  },
): Promise<CustomerProfileData> {
  const db = getAdminDb();
  const fallback: CustomerProfileData = {
    displayName: patch?.displayName ?? customer.name ?? "",
    email: customer.email ?? "",
    phone: patch?.phone ?? "",
    defaultAddress: patch?.defaultAddress ?? null,
  };
  if (!db) return fallback;

  const ref = db.collection("users").doc(customer.uid);
  const snap = await ref.get();
  const existing = snap.exists ? (snap.data() as Record<string, unknown>) : {};

  const nextDisplayName =
    patch?.displayName?.trim() ||
    (typeof existing.displayName === "string" && existing.displayName.trim()) ||
    customer.name ||
    "";
  const nextPhone =
    patch?.phone !== undefined
      ? patch.phone.trim()
      : typeof existing.phone === "string"
        ? existing.phone
        : "";
  const nextAddress =
    patch?.defaultAddress ??
    (existing.defaultAddress && typeof existing.defaultAddress === "object"
      ? (existing.defaultAddress as SavedDeliveryAddress)
      : null);

  if (!snap.exists || patch) {
    await ref.set(
      {
        uid: customer.uid,
        email: customer.email ?? (typeof existing.email === "string" ? existing.email : ""),
        displayName: nextDisplayName.slice(0, 120),
        phone: nextPhone.slice(0, 24),
        ...(nextAddress ? { defaultAddress: nextAddress } : {}),
        ...(!snap.exists ? { createdAt: FieldValue.serverTimestamp(), role: "customer" } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  return {
    displayName: nextDisplayName,
    email: customer.email ?? (typeof existing.email === "string" ? existing.email : ""),
    phone: nextPhone,
    defaultAddress: nextAddress,
  };
}

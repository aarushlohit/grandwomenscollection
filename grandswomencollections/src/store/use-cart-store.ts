import { create } from "zustand";
import type { CartItem } from "@/types";

export const CART_STORAGE_KEY = "gwc_cart_v1";
export const CART_EVENTS_STORAGE_KEY = "gwc_cart_events_v1";
const MAX_ITEMS = 50;
const MAX_QUANTITY = 20;
const MAX_PENDING_EVENTS = 50;

export type CartSyncStatus = "idle" | "syncing" | "synced" | "error";

export interface PendingCartEvent {
  action: "added" | "updated" | "removed";
  productId: string;
  quantity: number;
  size: CartItem["size"];
  color: CartItem["color"];
}

export interface ClientCartHistoryItem {
  productId: string;
  title: string;
  slug: string;
  image: string;
  unitPrice: number;
  quantity: number;
  size: CartItem["size"];
  color: CartItem["color"];
}

export interface ClientCartHistoryEntry {
  id: string;
  action: "added" | "updated" | "removed" | "merged" | "checkout_initiated" | "cleared";
  items: ClientCartHistoryItem[];
  note?: string;
  orderId?: string | null;
  totalInr?: number;
  createdAt: string;
}

export interface ClientSavedAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface ClientAccountProfile {
  displayName: string;
  email: string;
  phone: string;
  defaultAddress: ClientSavedAddress | null;
}

export interface ClientOrderRecord {
  id: string;
  invoiceNumber?: string;
  status: string;
  paymentStatus?: string;
  channel: string;
  razorpayPaymentId?: string;
  amountPaise: number;
  subtotalPaise: number;
  shippingPaise: number;
  refundedAmountPaise?: number;
  refunds?: Array<{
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
  shippingAddress: Partial<ClientSavedAddress> | null;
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

export function variantKey(item: Pick<CartItem, "productId" | "size" | "color">): string {
  return `${item.productId}::${item.size}::${item.color}`;
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

function removeLocalKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

interface CartState {
  items: CartItem[];
  pendingEvents: PendingCartEvent[];
  history: ClientCartHistoryEntry[];
  orders: ClientOrderRecord[];
  profile: ClientAccountProfile | null;
  hydrated: boolean;
  syncStatus: CartSyncStatus;
  mergeNotice: string | null;
  hydrate: () => void;
  addItem: (item: CartItem, options?: { recordGuestEvent?: boolean }) => CartItem[];
  updateQuantity: (
    productId: string,
    size: CartItem["size"],
    color: CartItem["color"],
    quantity: number,
    options?: { recordGuestEvent?: boolean },
  ) => CartItem[];
  removeItem: (
    productId: string,
    size?: CartItem["size"],
    color?: CartItem["color"],
    options?: { recordGuestEvent?: boolean },
  ) => { nextItems: CartItem[]; removed: CartItem | null };
  clearCart: () => void;
  resetForSignOut: () => void;
  setSyncStatus: (status: CartSyncStatus) => void;
  setMergeNotice: (notice: string | null) => void;
  applyServerSnapshot: (payload: {
    items?: CartItem[];
    history?: ClientCartHistoryEntry[];
    orders?: ClientOrderRecord[];
    profile?: ClientAccountProfile | null;
    clearPendingEvents?: boolean;
  }) => void;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  pendingEvents: [],
  history: [],
  orders: [],
  profile: null,
  hydrated: false,
  syncStatus: "idle",
  mergeNotice: null,

  hydrate: () => {
    if (get().hydrated) return;
    const savedItems = readLocalJson<CartItem[]>(CART_STORAGE_KEY, []);
    const savedEvents = readLocalJson<PendingCartEvent[]>(CART_EVENTS_STORAGE_KEY, []);
    set({
      items: Array.isArray(savedItems) ? savedItems.slice(0, MAX_ITEMS) : [],
      pendingEvents: Array.isArray(savedEvents) ? savedEvents.slice(-MAX_PENDING_EVENTS) : [],
      hydrated: true,
    });
  },

  addItem: (item, options) => {
    const state = get();
    const key = variantKey(item);
    const existing = state.items.find((entry) => variantKey(entry) === key);
    let nextItems: CartItem[];
    if (existing) {
      const nextQty = Math.min(MAX_QUANTITY, Math.max(1, existing.quantity + item.quantity));
      nextItems = state.items.map((entry) =>
        variantKey(entry) === key ? { ...entry, quantity: nextQty } : entry,
      );
    } else if (state.items.length < MAX_ITEMS) {
      nextItems = [
        ...state.items,
        {
          ...item,
          quantity: Math.min(MAX_QUANTITY, Math.max(1, item.quantity)),
        },
      ];
    } else {
      nextItems = state.items;
    }

    const nextPending = options?.recordGuestEvent
      ? [
          ...state.pendingEvents,
          {
            action: "added" as const,
            productId: item.productId,
            quantity: Math.min(MAX_QUANTITY, Math.max(1, item.quantity)),
            size: item.size,
            color: item.color,
          },
        ].slice(-MAX_PENDING_EVENTS)
      : state.pendingEvents;

    writeLocalJson(CART_STORAGE_KEY, nextItems);
    if (options?.recordGuestEvent) {
      writeLocalJson(CART_EVENTS_STORAGE_KEY, nextPending);
    }
    set({ items: nextItems, pendingEvents: nextPending, hydrated: true });
    return nextItems;
  },

  updateQuantity: (productId, size, color, quantity, options) => {
    const state = get();
    const clamped = Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));
    const key = variantKey({ productId, size, color });
    const nextItems = state.items.map((entry) =>
      variantKey(entry) === key ? { ...entry, quantity: clamped } : entry,
    );
    const nextPending = options?.recordGuestEvent
      ? [
          ...state.pendingEvents,
          { action: "updated" as const, productId, quantity: clamped, size, color },
        ].slice(-MAX_PENDING_EVENTS)
      : state.pendingEvents;

    writeLocalJson(CART_STORAGE_KEY, nextItems);
    if (options?.recordGuestEvent) {
      writeLocalJson(CART_EVENTS_STORAGE_KEY, nextPending);
    }
    set({ items: nextItems, pendingEvents: nextPending });
    return nextItems;
  },

  removeItem: (productId, size, color, options) => {
    const state = get();
    const removed =
      state.items.find((entry) =>
        size && color
          ? variantKey(entry) === variantKey({ productId, size, color })
          : entry.productId === productId,
      ) ?? null;

    const nextItems = state.items.filter((entry) =>
      size && color
        ? variantKey(entry) !== variantKey({ productId, size, color })
        : entry.productId !== productId,
    );

    const nextPending =
      options?.recordGuestEvent && removed
        ? [
            ...state.pendingEvents,
            {
              action: "removed" as const,
              productId: removed.productId,
              quantity: removed.quantity,
              size: removed.size,
              color: removed.color,
            },
          ].slice(-MAX_PENDING_EVENTS)
        : state.pendingEvents;

    writeLocalJson(CART_STORAGE_KEY, nextItems);
    if (options?.recordGuestEvent && removed) {
      writeLocalJson(CART_EVENTS_STORAGE_KEY, nextPending);
    }
    set({ items: nextItems, pendingEvents: nextPending });
    return { nextItems, removed };
  },

  clearCart: () => {
    writeLocalJson(CART_STORAGE_KEY, []);
    set({ items: [] });
  },

  resetForSignOut: () => {
    removeLocalKey(CART_STORAGE_KEY);
    removeLocalKey(CART_EVENTS_STORAGE_KEY);
    set({
      items: [],
      pendingEvents: [],
      history: [],
      orders: [],
      profile: null,
      syncStatus: "idle",
      mergeNotice: null,
    });
  },

  setSyncStatus: (syncStatus) => set({ syncStatus }),
  setMergeNotice: (mergeNotice) => set({ mergeNotice }),

  applyServerSnapshot: (payload) => {
    set((state) => {
      const nextItems = payload.items ?? state.items;
      const nextPending = payload.clearPendingEvents ? [] : state.pendingEvents;
      if (payload.items) {
        writeLocalJson(CART_STORAGE_KEY, nextItems);
      }
      if (payload.clearPendingEvents) {
        removeLocalKey(CART_EVENTS_STORAGE_KEY);
      }
      return {
        items: nextItems,
        pendingEvents: nextPending,
        history: payload.history ?? state.history,
        orders: payload.orders ?? state.orders,
        profile: payload.profile !== undefined ? payload.profile : state.profile,
      };
    });
  },
}));

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/auth-provider";
import {
  useCartStore,
  type ClientAccountProfile,
  type ClientCartHistoryEntry,
  type ClientOrderRecord,
} from "@/store/use-cart-store";
import type { CartItem } from "@/types";

interface CartSyncContextValue {
  syncReplace: (
    items: CartItem[],
    event?: {
      action: "added" | "updated" | "removed";
      productId: string;
      quantity: number;
      size: CartItem["size"];
      color: CartItem["color"];
    },
  ) => Promise<void>;
  syncClear: () => Promise<void>;
  refreshAccountCart: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const CartSyncContext = createContext<CartSyncContextValue>({
  syncReplace: async () => {},
  syncClear: async () => {},
  refreshAccountCart: async () => {},
  getIdToken: async () => null,
});

export function CartSyncProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const prevUidRef = useRef<string | null>(null);
  const mergingUidRef = useRef<string | null>(null);

  const getIdToken = useCallback(async () => {
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }, [user]);

  const refreshAccountCart = useCallback(async () => {
    if (!user) return;
    const token = await getIdToken();
    if (!token) return;
    useCartStore.getState().setSyncStatus("syncing");
    try {
      const res = await fetch("/api/cart?scope=full", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        useCartStore.getState().setSyncStatus("error");
        return;
      }
      const data = (await res.json()) as {
        items?: CartItem[];
        history?: ClientCartHistoryEntry[];
        orders?: ClientOrderRecord[];
        profile?: ClientAccountProfile | null;
      };
      useCartStore.getState().applyServerSnapshot({
        items: data.items,
        history: data.history,
        orders: data.orders,
        profile: data.profile ?? null,
      });
      useCartStore.getState().setSyncStatus("synced");
    } catch {
      useCartStore.getState().setSyncStatus("error");
    }
  }, [user, getIdToken]);

  const syncReplace = useCallback(
    async (
      items: CartItem[],
      event?: {
        action: "added" | "updated" | "removed";
        productId: string;
        quantity: number;
        size: CartItem["size"];
        color: CartItem["color"];
      },
    ) => {
      if (!user) return;
      const token = await getIdToken();
      if (!token) return;
      useCartStore.getState().setSyncStatus("syncing");
      try {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode: "replace",
            items,
            ...(event ? { event } : {}),
          }),
        });
        if (!res.ok) {
          useCartStore.getState().setSyncStatus("error");
          return;
        }
        const data = (await res.json()) as {
          items?: CartItem[];
          appendedHistory?: ClientCartHistoryEntry;
        };
        const currentHistory = useCartStore.getState().history;
        useCartStore.getState().applyServerSnapshot({
          items: data.items,
          ...(data.appendedHistory
            ? { history: [data.appendedHistory, ...currentHistory].slice(0, 40) }
            : {}),
        });
        useCartStore.getState().setSyncStatus("synced");
      } catch {
        useCartStore.getState().setSyncStatus("error");
      }
    },
    [user, getIdToken],
  );

  const syncClear = useCallback(async () => {
    if (!user) return;
    const token = await getIdToken();
    if (!token) return;
    useCartStore.getState().setSyncStatus("syncing");
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode: "clear" }),
      });
      if (!res.ok) {
        useCartStore.getState().setSyncStatus("error");
        return;
      }
      const data = (await res.json()) as {
        items?: CartItem[];
        appendedHistory?: ClientCartHistoryEntry;
      };
      const currentHistory = useCartStore.getState().history;
      useCartStore.getState().applyServerSnapshot({
        items: data.items ?? [],
        ...(data.appendedHistory
          ? { history: [data.appendedHistory, ...currentHistory].slice(0, 40) }
          : {}),
      });
      useCartStore.getState().setSyncStatus("synced");
    } catch {
      useCartStore.getState().setSyncStatus("error");
    }
  }, [user, getIdToken]);

  useEffect(() => {
    useCartStore.getState().hydrate();
  }, []);

  useEffect(() => {
    if (authLoading) return;
    const currentUid = user?.uid ?? null;
    const previousUid = prevUidRef.current;

    // User signed out — clear local browser copy so shared devices never leak previous bags.
    if (previousUid && !currentUid) {
      prevUidRef.current = null;
      mergingUidRef.current = null;
      useCartStore.getState().resetForSignOut();
      return;
    }

    if (!user || !currentUid) return;
    if (previousUid === currentUid || mergingUidRef.current === currentUid) return;

    mergingUidRef.current = currentUid;
    useCartStore.getState().hydrate();
    const localItems = [...useCartStore.getState().items];
    const localEvents = [...useCartStore.getState().pendingEvents];

    void (async () => {
      useCartStore.getState().setSyncStatus("syncing");
      try {
        const token = await user.getIdToken();
        // Fast read-only bag fetch when the signed-in visitor has no local guest items/events.
        if (localItems.length === 0 && localEvents.length === 0) {
          const bagRes = await fetch("/api/cart?scope=bag", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          });
          if (!bagRes.ok) {
            useCartStore.getState().setSyncStatus("error");
            mergingUidRef.current = null;
            return;
          }
          const bagData = (await bagRes.json()) as { items?: CartItem[] };
          prevUidRef.current = currentUid;
          useCartStore.getState().applyServerSnapshot({
            items: bagData.items ?? [],
            clearPendingEvents: true,
          });
          useCartStore.getState().setSyncStatus("synced");
          return;
        }

        const res = await fetch("/api/cart", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode: "merge",
            items: localItems,
            events: localEvents,
          }),
        });
        if (!res.ok) {
          useCartStore.getState().setSyncStatus("error");
          mergingUidRef.current = null;
          return;
        }
        const data = (await res.json()) as {
          items?: CartItem[];
          previousCount?: number;
          appendedCount?: number;
          history?: ClientCartHistoryEntry[];
          orders?: ClientOrderRecord[];
          profile?: ClientAccountProfile | null;
        };
        prevUidRef.current = currentUid;
        useCartStore.getState().applyServerSnapshot({
          items: data.items ?? [],
          history: data.history ?? [],
          orders: data.orders ?? [],
          profile: data.profile ?? null,
          clearPendingEvents: true,
        });

        const previousCount = data.previousCount ?? 0;
        const appendedCount = data.appendedCount ?? 0;
        if (previousCount > 0 && appendedCount > 0) {
          useCartStore
            .getState()
            .setMergeNotice(
              `Restored ${previousCount} item${previousCount === 1 ? "" : "s"} from your previous bag and appended ${appendedCount} new item${appendedCount === 1 ? "" : "s"}.`,
            );
        } else if (previousCount > 0 && localItems.length === 0) {
          useCartStore
            .getState()
            .setMergeNotice(
              `Welcome back — restored ${previousCount} saved item${previousCount === 1 ? "" : "s"} from your previous visit.`,
            );
        } else if (localItems.length > 0 && previousCount === 0) {
          useCartStore
            .getState()
            .setMergeNotice("Your bag is now synced and saved to your account history.");
        }
        useCartStore.getState().setSyncStatus("synced");
      } catch {
        mergingUidRef.current = null;
        useCartStore.getState().setSyncStatus("error");
      }
    })();
  }, [user, authLoading]);

  return (
    <CartSyncContext.Provider value={{ syncReplace, syncClear, refreshAccountCart, getIdToken }}>
      {children}
    </CartSyncContext.Provider>
  );
}

export function useCartSync(): CartSyncContextValue {
  return useContext(CartSyncContext);
}

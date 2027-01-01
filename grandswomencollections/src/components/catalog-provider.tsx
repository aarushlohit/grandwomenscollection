"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_STOREFRONT_CONFIG } from "@/lib/storefront-defaults";
import type { Category, Product, StorefrontConfig } from "@/types";

const SNAPSHOT_KEY = "gwc_catalog_snap_v1";
const REFRESH_THROTTLE_MS = 120_000; // 2 minutes — stops viral tab-switching storms

interface CatalogSnapshot {
  ts: number;
  products: Product[];
  categories: Category[];
  storefront: StorefrontConfig;
}

interface CatalogContextValue {
  products: Product[];
  categories: Category[];
  storefront: StorefrontConfig;
  loaded: boolean;
  refresh: (force?: boolean) => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue>({
  products: [],
  categories: [],
  storefront: DEFAULT_STOREFRONT_CONFIG,
  loaded: false,
  refresh: async () => {},
});

function hasAdminHintCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim() === "gwc_admin_ui=1");
}

function readSessionSnapshot(): CatalogSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatalogSnapshot;
    if (!parsed || typeof parsed.ts !== "number") return null;
    if (Date.now() - parsed.ts > REFRESH_THROTTLE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionSnapshot(snap: CatalogSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
  } catch {
    // Ignore private-mode or quota errors.
  }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [storefront, setStorefront] = useState<StorefrontConfig>(DEFAULT_STOREFRONT_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const lastFetchedRef = useRef<number>(0);
  const inflightRef = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async (force = false) => {
    const isAdmin = hasAdminHintCookie();
    const shouldBypass = force || isAdmin;
    const now = Date.now();
    if (!shouldBypass && lastFetchedRef.current > 0 && now - lastFetchedRef.current < REFRESH_THROTTLE_MS) {
      return;
    }
    if (inflightRef.current && !force) {
      return inflightRef.current;
    }

    const job = (async () => {
      try {
        const suffix = shouldBypass ? `?t=${Date.now()}` : "";
        const init: RequestInit = shouldBypass ? { cache: "no-store" } : {};
        const [catalogRes, storefrontRes] = await Promise.all([
          fetch(`/api/catalog${suffix}`, init),
          fetch(`/api/storefront${suffix}`, init),
        ]);
        let nextProducts: Product[] | undefined;
        let nextCategories: Category[] | undefined;
        let nextStorefront: StorefrontConfig | undefined;
        if (catalogRes.ok) {
          const data = (await catalogRes.json()) as { products?: Product[]; categories?: Category[] };
          if (Array.isArray(data.products)) {
            nextProducts = data.products;
            setProducts(data.products);
          }
          if (Array.isArray(data.categories)) {
            nextCategories = data.categories;
            setCategories(data.categories);
          }
        }
        if (storefrontRes.ok) {
          const data = (await storefrontRes.json()) as { storefront?: StorefrontConfig };
          if (data.storefront) {
            nextStorefront = data.storefront;
            setStorefront(data.storefront);
          }
        }
        lastFetchedRef.current = Date.now();
        if (!isAdmin && nextProducts && nextCategories && nextStorefront) {
          writeSessionSnapshot({
            ts: lastFetchedRef.current,
            products: nextProducts,
            categories: nextCategories,
            storefront: nextStorefront,
          });
        }
      } catch {
        // Keep current state if network request fails.
      } finally {
        setLoaded(true);
        inflightRef.current = null;
      }
    })();

    inflightRef.current = job;
    return job;
  }, []);

  useEffect(() => {
    const isAdmin = hasAdminHintCookie();
    if (!isAdmin) {
      const cached = readSessionSnapshot();
      if (cached) {
        setProducts(cached.products);
        setCategories(cached.categories);
        setStorefront(cached.storefront);
        setLoaded(true);
        lastFetchedRef.current = cached.ts;
        return;
      }
    }
    void refresh(isAdmin);
  }, [refresh]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void refresh(false);
    };
    const handleFocus = () => void refresh(false);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refresh]);

  return (
    <CatalogContext.Provider value={{ products, categories, storefront, loaded, refresh }}>
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogContextValue {
  return useContext(CatalogContext);
}

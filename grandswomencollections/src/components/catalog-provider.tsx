"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_STOREFRONT_CONFIG } from "@/lib/storefront-defaults";
import type { Category, Product, StorefrontConfig } from "@/types";

interface CatalogContextValue {
  products: Product[];
  categories: Category[];
  storefront: StorefrontConfig;
  loaded: boolean;
  refresh: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue>({
  products: [],
  categories: [],
  storefront: DEFAULT_STOREFRONT_CONFIG,
  loaded: false,
  refresh: async () => {},
});

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [storefront, setStorefront] = useState<StorefrontConfig>(DEFAULT_STOREFRONT_CONFIG);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [catalogRes, storefrontRes] = await Promise.all([
        fetch("/api/catalog", { cache: "no-store" }),
        fetch("/api/storefront", { cache: "no-store" }),
      ]);
      if (catalogRes.ok) {
        const data = (await catalogRes.json()) as { products?: Product[]; categories?: Category[] };
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.categories)) setCategories(data.categories);
      }
      if (storefrontRes.ok) {
        const data = (await storefrontRes.json()) as { storefront?: StorefrontConfig };
        if (data.storefront) setStorefront(data.storefront);
      }
    } catch {
      // Keep current state if network request fails.
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const handleFocus = () => void refresh();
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

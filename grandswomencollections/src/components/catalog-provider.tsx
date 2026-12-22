"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { categories as fallbackCategories, products as fallbackProducts } from "@/lib/data/catalog";
import type { Category, Product } from "@/types";

interface CatalogContextValue {
  products: Product[];
  categories: Category[];
  refresh: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue>({
  products: fallbackProducts,
  categories: fallbackCategories,
  refresh: async () => {},
});

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [categories, setCategories] = useState<Category[]>(fallbackCategories);

  async function refresh() {
    try {
      const res = await fetch("/api/catalog", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { products?: Product[]; categories?: Category[] };
      if (Array.isArray(data.products)) setProducts(data.products);
      if (Array.isArray(data.categories)) setCategories(data.categories);
    } catch {
      // Keep current catalog if network request fails.
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <CatalogContext.Provider value={{ products, categories, refresh }}>
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogContextValue {
  return useContext(CatalogContext);
}

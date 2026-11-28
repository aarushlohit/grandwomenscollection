"use client";

import { FormEvent, useEffect, useState } from "react";
import { collection, getDocs, limit, query } from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { backend } from "@/lib/firebase/backend";
import { getClientFirestore } from "@/lib/firebase/client";
import { products as fallbackProducts } from "@/lib/data/catalog";

interface ProductRow {
  id: string;
  slug: string;
  title: string;
  pricePaise?: number;
  price?: number;
  stock: number;
  category: string;
  active?: boolean;
}

export default function AdminProductsPage() {
  const { user, configured } = useAuth();
  const [items, setItems] = useState<ProductRow[]>(fallbackProducts);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [priceInr, setPriceInr] = useState("12999");
  const [stock, setStock] = useState("10");
  const [category, setCategory] = useState("sarees");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadProducts() {
    if (!configured || !user) return;
    try {
      const snap = await getDocs(query(collection(getClientFirestore(), "products"), limit(100)));
      if (!snap.empty) {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRow, "id">) })));
      }
    } catch {
      // Keep fallback catalog if Firestore is inaccessible.
    }
  }

  useEffect(() => {
    void loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, configured]);

  async function handleGenerateDescription() {
    if (!title.trim()) return;
    setBusy(true);
    setStatus("");
    try {
      const res = await backend.adminGenerateProductDescription({
        title: title.trim(),
        category,
        highlights: ["Handcrafted Indian luxury", "Pure silk & artisanal finish"],
      });
      const data = res.data as { description?: string };
      if (data.description) setDescription(data.description);
    } catch {
      setStatus("AI description generation requires an authenticated admin session.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const safeSlug = (slug || title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      await backend.adminMutateCatalog({
        entity: "product",
        action: "upsert",
        value: {
          id: safeSlug,
          slug: safeSlug,
          title: title.trim(),
          subtitle: "Curated luxury edition",
          description: description.trim() || "Handcrafted luxury garment from Grand Women's Collections.",
          pricePaise: Math.max(100, Math.round(Number(priceInr) * 100)),
          category,
          collection: "heritage-series",
          tags: [category],
          colors: ["Gold", "Crimson"],
          sizes: ["Free Size"],
          stock: Math.max(0, Math.round(Number(stock))),
          lowStockThreshold: 5,
          featured: true,
          active: true,
          images: [{ url: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80", alt: title.trim() }],
          specifications: ["Pure silk"],
        },
      });
      setStatus(`Saved product "${title.trim()}" to Firestore.`);
      setTitle("");
      setSlug("");
      setDescription("");
      await loadProducts();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to save product (admin role required).");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate(id: string) {
    setStatus("");
    try {
      await backend.adminMutateCatalog({ entity: "product", action: "delete", id });
      setStatus(`Deactivated product "${id}".`);
      await loadProducts();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to deactivate product.");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-5xl">Products</h1>
        {status && <p className="mt-2 text-xs text-amber-300">{status}</p>}
      </div>

      <Card className="p-6 text-black">
        <h2 className="font-serif text-2xl">Add / Update Product</h2>
        <form onSubmit={handleCreateProduct} className="mt-4 grid gap-4 md:grid-cols-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Product title" className="rounded-lg border border-black/15 px-3 py-2 text-sm" />
          <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="Slug (optional)" className="rounded-lg border border-black/15 px-3 py-2 text-sm" />
          <input value={priceInr} onChange={(e) => setPriceInr(e.target.value)} required type="number" min="1" placeholder="Price (INR)" className="rounded-lg border border-black/15 px-3 py-2 text-sm" />
          <input value={stock} onChange={(e) => setStock(e.target.value)} required type="number" min="0" placeholder="Stock" className="rounded-lg border border-black/15 px-3 py-2 text-sm" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} required placeholder="Category slug (e.g. sarees)" className="rounded-lg border border-black/15 px-3 py-2 text-sm" />
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy || !title.trim()} onClick={() => void handleGenerateDescription()} className="rounded-full border border-black/20 px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-black/5 disabled:opacity-40">
              AI Generate Copy
            </button>
          </div>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Product description (min 10 chars)" className="rounded-lg border border-black/15 px-3 py-2 text-sm md:col-span-2" />
          <div>
            <button type="submit" disabled={busy} className="rounded-full bg-[#171310] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#b98a3d] disabled:opacity-50">
              {busy ? "Saving…" : "Save Product"}
            </button>
          </div>
        </form>
      </Card>

      <div className="grid gap-4">
        {items.map((product) => {
          const displayPrice = typeof product.pricePaise === "number" ? Math.round(product.pricePaise / 100) : (product.price ?? 0);
          return (
            <Card key={product.id} className="flex flex-wrap items-center justify-between gap-4 p-6 text-black">
              <div>
                <p className="font-medium">{product.title}</p>
                <p className="mt-1 text-xs text-black/60">{product.stock} in stock · ₹{displayPrice.toLocaleString("en-IN")} · {product.category}</p>
              </div>
              {configured && user && (
                <button
                  onClick={() => void handleDeactivate(product.id)}
                  className="rounded-full border border-red-600/30 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-red-700 hover:bg-red-50"
                >
                  Deactivate
                </button>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

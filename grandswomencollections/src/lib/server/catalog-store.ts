import { FieldValue } from "firebase-admin/firestore";
import { revalidateTag } from "next/cache";
import { getAdminDb } from "@/lib/server/firebase-admin";
import type { Category, Product } from "@/types";

export interface CatalogData {
  products: Product[];
  categories: Category[];
}

const PRODUCTS_COLLECTION = "products";
const CATEGORIES_COLLECTION = "categories";
const CACHE_TTL_MS = 60_000; // 60s in-memory TTL protects Spark 50k/day Firestore read cap.

let cachedCatalog: CatalogData | null = null;
let cacheExpiresAt = 0;

export function clearCatalogCache(): void {
  cachedCatalog = null;
  cacheExpiresAt = 0;
  try {
    revalidateTag("catalog");
  } catch {
    // Safe outside Next.js request context.
  }
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function normalizeProduct(id: string, data: Record<string, unknown>): Product {
  const pricePaise = typeof data.pricePaise === "number" ? data.pricePaise : undefined;
  const price =
    typeof data.price === "number"
      ? data.price
      : pricePaise !== undefined
        ? Math.round(pricePaise / 100)
        : 0;
  const compareAtPricePaise =
    typeof data.compareAtPricePaise === "number" ? data.compareAtPricePaise : undefined;
  const compareAtPrice =
    typeof data.compareAtPrice === "number"
      ? data.compareAtPrice
      : compareAtPricePaise !== undefined
        ? Math.round(compareAtPricePaise / 100)
        : undefined;
  const status: "published" | "draft" =
    data.status === "draft" || data.active === false ? "draft" : "published";

  const createdAtRaw = data.createdAt;
  const createdAt =
    typeof createdAtRaw === "string"
      ? createdAtRaw
      : createdAtRaw && typeof (createdAtRaw as { toDate?: () => Date }).toDate === "function"
        ? (createdAtRaw as { toDate: () => Date }).toDate().toISOString()
        : undefined;

  return {
    id: typeof data.id === "string" ? data.id : id,
    slug: typeof data.slug === "string" ? data.slug : id,
    title: typeof data.title === "string" ? data.title : "Untitled",
    subtitle: typeof data.subtitle === "string" ? data.subtitle : "",
    price,
    ...(compareAtPrice && compareAtPrice > price ? { compareAtPrice } : {}),
    category: typeof data.category === "string" ? data.category : "",
    collection: typeof data.collection === "string" ? data.collection : "",
    tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
    colors:
      Array.isArray(data.colors) && data.colors.length > 0
        ? (data.colors as Product["colors"])
        : ["Gold"],
    sizes:
      Array.isArray(data.sizes) && data.sizes.length > 0
        ? (data.sizes as Product["sizes"])
        : ["Free Size"],
    stock: typeof data.stock === "number" ? data.stock : 0,
    featured: Boolean(data.featured),
    status,
    ...(createdAt ? { createdAt } : {}),
    rating: typeof data.rating === "number" ? data.rating : 5.0,
    reviewCount: typeof data.reviewCount === "number" ? data.reviewCount : 0,
    images: Array.isArray(data.images) ? (data.images as Product["images"]) : [],
    description: typeof data.description === "string" ? data.description : "",
    specifications: Array.isArray(data.specifications)
      ? (data.specifications as string[])
      : [],
  };
}

function normalizeCategory(id: string, data: Record<string, unknown>): Category {
  return {
    id: typeof data.id === "string" ? data.id : id,
    slug: typeof data.slug === "string" ? data.slug : id,
    title: typeof data.title === "string" ? data.title : id,
    description: typeof data.description === "string" ? data.description : "",
    image: typeof data.image === "string" ? data.image : "",
  };
}

/**
 * Cached Firestore catalog reader. Intentionally returns empty arrays when
 * Firestore contains no products/categories (no hardcoded demo items).
 */
export async function readCatalog(options?: { bypassCache?: boolean }): Promise<CatalogData> {
  const now = Date.now();
  if (!options?.bypassCache && cachedCatalog && now < cacheExpiresAt) {
    return cachedCatalog;
  }

  const db = getAdminDb();
  if (!db) {
    return { products: [], categories: [] };
  }

  try {
    const [prodSnap, catSnap] = await Promise.all([
      db.collection(PRODUCTS_COLLECTION).get(),
      db.collection(CATEGORIES_COLLECTION).get(),
    ]);

    const products = prodSnap.docs
      .map((doc) => normalizeProduct(doc.id, doc.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

    const categories = catSnap.docs
      .map((doc) => normalizeCategory(doc.id, doc.data() as Record<string, unknown>))
      .sort((a, b) => a.title.localeCompare(b.title));

    const result: CatalogData = { products, categories };
    cachedCatalog = result;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return result;
  } catch (err) {
    console.error("[catalog-store] Firestore read failed:", err);
    return cachedCatalog ?? { products: [], categories: [] };
  }
}

/**
 * Batched point-read lookup (`db.getAll` — Firestore's join equivalent) so checkout
 * and order APIs fetch only the requested product documents instead of scanning all.
 */
export async function getProductsByIds(productIds: string[]): Promise<Map<string, Product>> {
  const uniqueIds = [...new Set(productIds.filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)))];
  const map = new Map<string, Product>();
  if (uniqueIds.length === 0) return map;

  const db = getAdminDb();
  if (!db) return map;

  const refs = uniqueIds.map((id) => db.collection(PRODUCTS_COLLECTION).doc(id));
  const snaps = await db.getAll(...refs);
  snaps.forEach((snap) => {
    if (!snap.exists) return;
    map.set(snap.id, normalizeProduct(snap.id, snap.data() as Record<string, unknown>));
  });
  return map;
}

function requireAdminDb() {
  const db = getAdminDb();
  if (!db) {
    throw new Error(
      "Firestore admin credentials are not configured. Set FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY.",
    );
  }
  return db;
}

export async function saveProduct(product: Product): Promise<void> {
  const db = requireAdminDb();
  const payload: Record<string, unknown> = {
    ...product,
    pricePaise: Math.round(product.price * 100),
    active: product.status !== "draft",
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (product.compareAtPrice && product.compareAtPrice > product.price) {
    payload.compareAtPricePaise = Math.round(product.compareAtPrice * 100);
  } else {
    payload.compareAtPrice = FieldValue.delete();
    payload.compareAtPricePaise = FieldValue.delete();
  }
  await db.collection(PRODUCTS_COLLECTION).doc(product.id).set(payload, { merge: true });
  clearCatalogCache();
}

export async function deleteProduct(productId: string): Promise<void> {
  const db = requireAdminDb();
  await db.collection(PRODUCTS_COLLECTION).doc(productId).delete();
  clearCatalogCache();
}

export async function saveCategory(category: Category): Promise<void> {
  const db = requireAdminDb();
  await db.collection(CATEGORIES_COLLECTION).doc(category.id).set(
    {
      ...category,
      active: true,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  clearCatalogCache();
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const db = requireAdminDb();
  await db.collection(CATEGORIES_COLLECTION).doc(categoryId).delete();
  clearCatalogCache();
}

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { purgeCloudflareCache } from "@/lib/server/cloudflare-purge";
import { getAdminDb } from "@/lib/server/firebase-admin";
import type { Category, Product } from "@/types";

export interface CatalogData {
  products: Product[];
  categories: Category[];
}

const PRODUCTS_COLLECTION = "products";
const CATEGORIES_COLLECTION = "categories";
const SETTINGS_COLLECTION = "settings";
const CATALOG_SNAPSHOT_DOC = "catalogSnapshot";

export function clearCatalogCache(): void {
  try {
    revalidateTag("catalog");
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/categories");
    revalidatePath("/collections");
    revalidatePath("/sitemap.xml");
  } catch {
    // Safe outside Next.js request context.
  }
  void purgeCloudflareCache(["/", "/shop", "/categories", "/collections", "/api/catalog"]);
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

async function rebuildCatalogSnapshot(db: FirebaseFirestore.Firestore): Promise<CatalogData> {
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

  await db
    .collection(SETTINGS_COLLECTION)
    .doc(CATALOG_SNAPSHOT_DOC)
    .set({
      products,
      categories,
      public: false, // Server-only rollup document (never exposed to client SDK rules).
      updatedAt: new Date().toISOString(),
    });

  return { products, categories };
}

async function fetchCatalogFromFirestore(): Promise<CatalogData> {
  const db = getAdminDb();
  if (!db) {
    return { products: [], categories: [] };
  }

  try {
    // Fast path: 1 Firestore read instead of scanning N products + M categories.
    const snap = await db.collection(SETTINGS_COLLECTION).doc(CATALOG_SNAPSHOT_DOC).get();
    if (snap.exists) {
      const data = snap.data() as Partial<CatalogData>;
      if (Array.isArray(data.products) && Array.isArray(data.categories)) {
        return {
          products: data.products,
          categories: data.categories,
        };
      }
    }
    return await rebuildCatalogSnapshot(db);
  } catch (err) {
    console.error("[catalog-store] Firestore read failed:", err);
    return { products: [], categories: [] };
  }
}

const getCachedCatalog = unstable_cache(
  fetchCatalogFromFirestore,
  ["gwc-catalog-v1"],
  { tags: ["catalog"], revalidate: 300 },
);

/**
 * Cached catalog read cutting Firestore reads by ~99% at high traffic while
 * `clearCatalogCache()` invalidates immediately whenever an admin edits products or categories.
 * Note: checkout pricing uses `getProductsByIds()` (always live, never cached).
 */
export async function readCatalog(): Promise<CatalogData> {
  try {
    return await getCachedCatalog();
  } catch {
    return fetchCatalogFromFirestore();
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
  await rebuildCatalogSnapshot(db).catch(() => {});
  clearCatalogCache();
}

export async function deleteProduct(productId: string): Promise<void> {
  const db = requireAdminDb();
  await db.collection(PRODUCTS_COLLECTION).doc(productId).delete();
  await rebuildCatalogSnapshot(db).catch(() => {});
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
  await rebuildCatalogSnapshot(db).catch(() => {});
  clearCatalogCache();
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const db = requireAdminDb();
  await db.collection(CATEGORIES_COLLECTION).doc(categoryId).delete();
  await rebuildCatalogSnapshot(db).catch(() => {});
  clearCatalogCache();
}

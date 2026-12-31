import { FieldValue } from "firebase-admin/firestore";
import { revalidateTag } from "next/cache";
import { DEFAULT_STOREFRONT_CONFIG } from "@/lib/storefront-defaults";
import { getAdminDb } from "@/lib/server/firebase-admin";
import type { StorefrontConfig } from "@/types";

const SETTINGS_COLLECTION = "settings";
const STOREFRONT_DOC_ID = "storefront";
const CACHE_TTL_MS = 60_000; // 60s in-memory TTL protects Spark Firestore read quota.

let cachedConfig: StorefrontConfig | null = null;
let cacheExpiresAt = 0;

export function clearStorefrontCache(): void {
  cachedConfig = null;
  cacheExpiresAt = 0;
  try {
    revalidateTag("storefront");
  } catch {
    // Safe outside Next.js request context.
  }
}

export async function readStorefrontConfig(options?: { bypassCache?: boolean }): Promise<StorefrontConfig> {
  const now = Date.now();
  if (!options?.bypassCache && cachedConfig && now < cacheExpiresAt) {
    return cachedConfig;
  }

  const db = getAdminDb();
  if (!db) {
    return DEFAULT_STOREFRONT_CONFIG;
  }

  try {
    const snap = await db.collection(SETTINGS_COLLECTION).doc(STOREFRONT_DOC_ID).get();
    if (!snap.exists) {
      cachedConfig = DEFAULT_STOREFRONT_CONFIG;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return DEFAULT_STOREFRONT_CONFIG;
    }

    const data = snap.data() as Partial<StorefrontConfig>;
    const merged: StorefrontConfig = {
      brandStory: { ...DEFAULT_STOREFRONT_CONFIG.brandStory, ...(data.brandStory ?? {}) },
      bridalEdit: { ...DEFAULT_STOREFRONT_CONFIG.bridalEdit, ...(data.bridalEdit ?? {}) },
      houseCollections:
        Array.isArray(data.houseCollections) && data.houseCollections.length > 0
          ? data.houseCollections
          : DEFAULT_STOREFRONT_CONFIG.houseCollections,
      legacyCategories:
        Array.isArray(data.legacyCategories) && data.legacyCategories.length > 0
          ? data.legacyCategories
          : DEFAULT_STOREFRONT_CONFIG.legacyCategories,
      craftItems:
        Array.isArray(data.craftItems) && data.craftItems.length > 0
          ? data.craftItems
          : DEFAULT_STOREFRONT_CONFIG.craftItems,
      occasions:
        Array.isArray(data.occasions) && data.occasions.length > 0
          ? data.occasions
          : DEFAULT_STOREFRONT_CONFIG.occasions,
      philosophy: { ...DEFAULT_STOREFRONT_CONFIG.philosophy, ...(data.philosophy ?? {}) },
      collections: Array.isArray(data.collections) ? data.collections : [],
      ...(typeof data.updatedAt === "string" ? { updatedAt: data.updatedAt } : {}),
    };

    cachedConfig = merged;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return merged;
  } catch (err) {
    console.error("[storefront-store] Firestore read failed:", err);
    return cachedConfig ?? DEFAULT_STOREFRONT_CONFIG;
  }
}

export async function saveStorefrontConfig(config: StorefrontConfig): Promise<StorefrontConfig> {
  const db = getAdminDb();
  if (!db) {
    throw new Error("Firestore admin credentials are not configured.");
  }

  const nowIso = new Date().toISOString();
  const payload = {
    ...config,
    public: true,
    updatedAt: nowIso,
    serverUpdatedAt: FieldValue.serverTimestamp(),
  };

  await db.collection(SETTINGS_COLLECTION).doc(STOREFRONT_DOC_ID).set(payload, { merge: false });
  cachedConfig = { ...config, updatedAt: nowIso };
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  try {
    revalidateTag("storefront");
  } catch {
    // Safe outside Next.js request context.
  }
  return cachedConfig;
}

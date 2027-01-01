import type { MetadataRoute } from "next";
import { readCatalog } from "@/lib/server/catalog-store";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

const SITE_BASE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://grandwomenscollection.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = [
    "",
    "/shop",
    "/collections",
    "/categories",
    "/about",
    "/track",
    "/contact",
    "/faq",
    "/shipping",
    "/returns",
    "/privacy",
    "/terms",
  ];

  const now = new Date();
  const entries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: `${SITE_BASE}${path}`,
    lastModified: now,
    changeFrequency: path === "" || path === "/shop" ? "daily" : "weekly",
    priority: path === "" ? 1 : path === "/shop" ? 0.9 : 0.7,
  }));

  try {
    const [catalog, storefront] = await Promise.all([readCatalog(), readStorefrontConfig()]);
    for (const product of catalog.products) {
      if (product.status === "draft" || !product.slug) continue;
      entries.push({
        url: `${SITE_BASE}/shop/${encodeURIComponent(product.slug)}`,
        lastModified: product.createdAt ? new Date(product.createdAt) : now,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
    for (const category of catalog.categories) {
      if (!category.slug) continue;
      entries.push({
        url: `${SITE_BASE}/category/${encodeURIComponent(category.slug)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }
    for (const collection of storefront.collections) {
      if (!collection.slug) continue;
      entries.push({
        url: `${SITE_BASE}/collections/${encodeURIComponent(collection.slug)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }
  } catch {
    // Return static entries if Firestore is temporarily unreachable.
  }

  return entries;
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, refreshAdminSessionCookie, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { readCatalog, saveProduct, slugify } from "@/lib/server/catalog-store";
import { uploadImageToCloudinary } from "@/lib/server/cloudinary";
import { isSafeImageUrl, isSameOrigin } from "@/lib/server/security";
import type { Product, ProductImage } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const catalog = await readCatalog();
  return NextResponse.json(
    { products: catalog.products },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const unauthorized = await requireAdminApi();
  if (unauthorized) {
    await recordAuditEvent({
      request,
      action: "product.create",
      resource: "/api/admin/products",
      outcome: "denied",
    });
    return unauthorized;
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let rawName = "";
    let rawCategory = "";
    let rawCollection = "";
    let rawPrice = NaN;
    let rawCompareAtPrice: number | undefined;
    let featured = false;
    let status: "published" | "draft" = "published";
    let images: ProductImage[] = [];

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        name?: string;
        category?: string;
        collection?: string;
        price?: number | string;
        compareAtPrice?: number | string | null;
        featured?: boolean;
        status?: string;
        images?: Array<{ url?: string; alt?: string }>;
      };
      rawName = String(body.name ?? "").trim().slice(0, 120);
      rawCategory = String(body.category ?? "").trim().slice(0, 80);
      rawCollection = typeof body.collection === "string" ? body.collection.trim().slice(0, 80) : "";
      if (rawCollection && !/^[a-z0-9-]+$/.test(rawCollection)) {
        return NextResponse.json({ error: "Invalid collection reference." }, { status: 400 });
      }
      rawPrice = Number(body.price);
      if (body.compareAtPrice !== undefined && body.compareAtPrice !== null && String(body.compareAtPrice).trim() !== "") {
        const parsedCompare = Number(body.compareAtPrice);
        if (!Number.isFinite(parsedCompare) || parsedCompare < 0 || parsedCompare > 50_000_000) {
          return NextResponse.json({ error: "Original price must be a valid number." }, { status: 400 });
        }
        rawCompareAtPrice = Math.round(parsedCompare);
      }
      featured = Boolean(body.featured);
      if (body.status !== undefined && body.status !== "draft" && body.status !== "published") {
        return NextResponse.json({ error: "Invalid visibility status." }, { status: 400 });
      }
      status = body.status === "draft" ? "draft" : "published";
      if (Array.isArray(body.images)) {
        images = body.images
          .slice(0, 12)
          .map((img) => ({
            url: typeof img?.url === "string" ? img.url.trim() : "",
            alt: typeof img?.alt === "string" && img.alt.trim() ? img.alt.trim().slice(0, 160) : rawName,
          }))
          .filter((img) => img.url && isSafeImageUrl(img.url));
      }
    } else {
      const formData = await request.formData();
      rawName = String(formData.get("name") ?? "").trim();
      rawCategory = String(formData.get("category") ?? "").trim();
      rawPrice = Number(formData.get("price"));
      const compareEntry = String(formData.get("compareAtPrice") ?? "").trim();
      if (compareEntry !== "") {
        const parsedCompare = Number(compareEntry);
        if (Number.isFinite(parsedCompare) && parsedCompare > 0) {
          rawCompareAtPrice = Math.round(parsedCompare);
        }
      }
      featured = String(formData.get("featured") ?? "false") === "true";
      const rawStatus = String(formData.get("status") ?? "published");
      if (rawStatus !== "draft" && rawStatus !== "published") {
        return NextResponse.json({ error: "Invalid visibility status." }, { status: 400 });
      }
      status = rawStatus;

      const imageFiles = formData
        .getAll("images")
        .concat(formData.getAll("image"))
        .filter((entry): entry is File => entry instanceof File && entry.size > 0);
      if (imageFiles.length > 12) {
        return NextResponse.json(
          { error: "You can upload up to 12 images at a time." },
          { status: 400 },
        );
      }
      for (const file of imageFiles) {
        const url = await uploadImageToCloudinary(file);
        images.push({ url, alt: rawName });
      }
    }

    if (!rawName || rawName.length < 2) {
      return NextResponse.json({ error: "Please enter a saree name (at least 2 characters)." }, { status: 400 });
    }
    if (!rawCategory) {
      return NextResponse.json({ error: "Please select a category." }, { status: 400 });
    }
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
      return NextResponse.json({ error: "Please enter a valid selling price greater than 0." }, { status: 400 });
    }
    if (images.length === 0) {
      return NextResponse.json({ error: "Please upload at least one saree image." }, { status: 400 });
    }

    const catalog = await readCatalog();
    const categoryObj = catalog.categories.find((cat) => cat.slug === rawCategory);
    if (!categoryObj) {
      return NextResponse.json({ error: "Selected category does not exist. Please pick a valid category." }, { status: 400 });
    }

    const baseSlug = slugify(rawName) || "saree";
    let uniqueSlug = baseSlug;
    let counter = 2;
    while (catalog.products.some((p) => p.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter += 1;
    }

    const sellingPrice = Math.round(rawPrice);
    const compareAtPrice =
      rawCompareAtPrice && rawCompareAtPrice > sellingPrice ? rawCompareAtPrice : undefined;

    const product: Product = {
      id: `prd-${crypto.randomUUID().slice(0, 8)}`,
      slug: uniqueSlug,
      title: rawName,
      subtitle: categoryObj.title,
      price: sellingPrice,
      ...(compareAtPrice ? { compareAtPrice } : {}),
      category: rawCategory,
      collection: rawCollection,
      tags: [rawCategory, "saree"],
      colors: ["Gold"],
      sizes: ["Free Size"],
      stock: 10,
      featured,
      status,
      createdAt: new Date().toISOString(),
      rating: 5.0,
      reviewCount: 0,
      images,
      description: `${rawName} — curated from Grand Women's Collections.`,
      specifications: ["Quality verified", "Pan-India insured delivery"],
    };

    await saveProduct(product);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "product.create",
      resource: `/api/admin/products/${product.id}`,
      outcome: "success",
      details: { category: product.category, status: product.status ?? "published" },
    });

    const res = NextResponse.json({ product }, { status: 201 });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save saree.";
    const statusCode = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

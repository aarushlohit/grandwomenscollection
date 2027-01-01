import { NextResponse } from "next/server";
import { getAdminSession, refreshAdminSessionCookie, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { deleteProduct, readCatalog, saveProduct } from "@/lib/server/catalog-store";
import {
  deleteCloudinaryImageIfManaged,
  uploadImageToCloudinary,
} from "@/lib/server/cloudinary";
import { isSafeImageUrl, isSameOrigin, isValidResourceId } from "@/lib/server/security";
import type { Product, ProductImage } from "@/types";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const unauthorized = await requireAdminApi();
  if (unauthorized) {
    await recordAuditEvent({
      request,
      action: "product.update",
      resource: "/api/admin/products/[id]",
      outcome: "denied",
    });
    return unauthorized;
  }

  const { id } = await context.params;
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  try {
    const catalog = await readCatalog();
    const existing = catalog.products.find((p) => p.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Saree not found." }, { status: 404 });
    }
    const contentType = request.headers.get("content-type") ?? "";

    let rawName = existing.title;
    let rawCategory = existing.category;
    let rawCollection = existing.collection ?? "";
    let rawPrice = existing.price;
    let rawCompareAtPrice: number | undefined = existing.compareAtPrice;
    let featured = existing.featured;
    let status: "published" | "draft" = existing.status === "draft" ? "draft" : "published";
    let nextImages: ProductImage[] = existing.images;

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

      if (body.name !== undefined) rawName = String(body.name).trim().slice(0, 120);
      if (body.category !== undefined) rawCategory = String(body.category).trim().slice(0, 80);
      if (body.collection !== undefined) {
        const cleaned = String(body.collection).trim().slice(0, 80);
        if (cleaned && !/^[a-z0-9-]+$/.test(cleaned)) {
          return NextResponse.json({ error: "Invalid collection reference." }, { status: 400 });
        }
        rawCollection = cleaned;
      }
      if (body.price !== undefined) rawPrice = Number(body.price);
      if (body.compareAtPrice !== undefined) {
        if (body.compareAtPrice === null || String(body.compareAtPrice).trim() === "") {
          rawCompareAtPrice = undefined;
        } else {
          const parsedCompare = Number(body.compareAtPrice);
          if (!Number.isFinite(parsedCompare) || parsedCompare < 0 || parsedCompare > 50_000_000) {
            return NextResponse.json({ error: "Original price must be a valid number." }, { status: 400 });
          }
          rawCompareAtPrice = Math.round(parsedCompare);
        }
      }
      if (body.featured !== undefined) featured = Boolean(body.featured);
      if (body.status !== undefined) {
        if (body.status !== "draft" && body.status !== "published") {
          return NextResponse.json({ error: "Invalid visibility status." }, { status: 400 });
        }
        status = body.status;
      }
      if (Array.isArray(body.images)) {
        nextImages = body.images
          .slice(0, 12)
          .map((img) => ({
            url: typeof img?.url === "string" ? img.url.trim() : "",
            alt: typeof img?.alt === "string" && img.alt.trim() ? img.alt.trim().slice(0, 160) : rawName,
          }))
          .filter((img) => img.url && isSafeImageUrl(img.url));
      }
    } else {
      const formData = await request.formData();
      if (formData.has("name")) rawName = String(formData.get("name") ?? "").trim();
      if (formData.has("category")) rawCategory = String(formData.get("category") ?? "").trim();
      if (formData.has("price")) rawPrice = Number(formData.get("price"));
      if (formData.has("compareAtPrice")) {
        const compareEntry = String(formData.get("compareAtPrice") ?? "").trim();
        if (!compareEntry) {
          rawCompareAtPrice = undefined;
        } else {
          const parsedCompare = Number(compareEntry);
          if (!Number.isFinite(parsedCompare) || parsedCompare < 0 || parsedCompare > 50_000_000) {
            return NextResponse.json({ error: "Original price must be a valid number." }, { status: 400 });
          }
          rawCompareAtPrice = parsedCompare > 0 ? Math.round(parsedCompare) : undefined;
        }
      }
      if (formData.has("featured")) featured = String(formData.get("featured")) === "true";
      if (formData.has("status")) {
        const rawStatus = String(formData.get("status") ?? "");
        if (rawStatus !== "draft" && rawStatus !== "published") {
          return NextResponse.json({ error: "Invalid visibility status." }, { status: 400 });
        }
        status = rawStatus;
      }

      const imageEntry = formData.get("image");
      if (imageEntry instanceof File && imageEntry.size > 0) {
        const uploadedUrl = await uploadImageToCloudinary(imageEntry);
        nextImages = [{ url: uploadedUrl, alt: rawName }, ...existing.images.slice(1)];
      } else if (existing.images.length > 0) {
        nextImages = [{ ...existing.images[0], alt: rawName }, ...existing.images.slice(1)];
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
    if (nextImages.length === 0) {
      return NextResponse.json({ error: "A saree must have at least one image." }, { status: 400 });
    }

    const categoryObj = catalog.categories.find((cat) => cat.slug === rawCategory);
    if (!categoryObj) {
      return NextResponse.json({ error: "Selected category does not exist." }, { status: 400 });
    }

    const sellingPrice = Math.round(rawPrice);
    const compareAtPrice =
      rawCompareAtPrice && rawCompareAtPrice > sellingPrice ? rawCompareAtPrice : undefined;

    const updated: Product = {
      ...existing,
      title: rawName,
      category: rawCategory,
      collection: rawCollection,
      price: sellingPrice,
      ...(compareAtPrice ? { compareAtPrice } : { compareAtPrice: undefined }),
      featured,
      status,
      images: nextImages,
    };

    await saveProduct(updated);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "product.update",
      resource: `/api/admin/products/${id}`,
      outcome: "success",
    });

    const otherUrls = new Set(
      catalog.products
        .filter((p) => p.id !== id)
        .flatMap((p) => p.images.map((i) => i.url))
        .concat(nextImages.map((i) => i.url)),
    );
    for (const oldImg of existing.images) {
      if (!otherUrls.has(oldImg.url)) {
        await deleteCloudinaryImageIfManaged(oldImg.url);
      }
    }

    const res = NextResponse.json({ product: updated });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update saree.";
    const statusCode = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const unauthorized = await requireAdminApi();
  if (unauthorized) {
    await recordAuditEvent({
      request,
      action: "product.delete",
      resource: "/api/admin/products/[id]",
      outcome: "denied",
    });
    return unauthorized;
  }

  const { id } = await context.params;
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  try {
    const catalog = await readCatalog();
    const removed = catalog.products.find((p) => p.id === id);
    if (!removed) {
      return NextResponse.json({ error: "Saree not found." }, { status: 404 });
    }

    await deleteProduct(id);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "product.delete",
      resource: `/api/admin/products/${id}`,
      outcome: "success",
    });

    const stillUsedUrls = new Set(
      catalog.products
        .filter((p) => p.id !== id)
        .flatMap((p) => p.images.map((i) => i.url)),
    );
    for (const img of removed.images) {
      if (!stillUsedUrls.has(img.url)) {
        await deleteCloudinaryImageIfManaged(img.url);
      }
    }

    const res = NextResponse.json({ deletedId: id });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete saree.";
    const statusCode = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

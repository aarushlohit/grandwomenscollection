import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, refreshAdminSessionCookie, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { readCatalog, saveCategory, slugify } from "@/lib/server/catalog-store";
import { isSafeImageUrl, isSameOrigin } from "@/lib/server/security";
import type { Category } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const catalog = await readCatalog();
  return NextResponse.json(
    { categories: catalog.categories },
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
      action: "category.create",
      resource: "/api/admin/categories",
      outcome: "denied",
    });
    return unauthorized;
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      image?: string;
    };
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const description =
      typeof body?.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 200)
        : `Curated ${name.toLowerCase()} collection.`;
    const image = typeof body?.image === "string" ? body.image.trim() : "";
    if (!isSafeImageUrl(image)) {
      return NextResponse.json({ error: "Invalid cover image URL." }, { status: 400 });
    }
    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Please enter a category name (at least 2 characters)." }, { status: 400 });
    }
    if (name.length > 60) {
      return NextResponse.json({ error: "Category name must be 60 characters or fewer." }, { status: 400 });
    }

    const catalog = await readCatalog();
    const baseSlug = slugify(name);
    if (!baseSlug) {
      return NextResponse.json({ error: "Please use letters or numbers in the category name." }, { status: 400 });
    }

    const duplicate = catalog.categories.some(
      (cat) => cat.title.toLowerCase() === name.toLowerCase() || cat.slug === baseSlug,
    );
    if (duplicate) {
      return NextResponse.json({ error: `A category named "${name}" already exists.` }, { status: 409 });
    }

    const category: Category = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      slug: baseSlug,
      title: name,
      description,
      image,
    };

    await saveCategory(category);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "category.create",
      resource: `/api/admin/categories/${category.id}`,
      outcome: "success",
    });

    const res = NextResponse.json({ category }, { status: 201 });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create category.";
    const statusCode = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

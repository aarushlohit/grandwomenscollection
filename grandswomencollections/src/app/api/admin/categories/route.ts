import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { readCatalog, saveCategory, slugify } from "@/lib/server/catalog-store";
import { isSameOrigin } from "@/lib/server/security";
import type { Category } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const catalog = await readCatalog({ bypassCache: true });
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
    const body = (await request.json()) as { name?: string };
    const name = typeof body?.name === "string" ? body.name.trim() : "";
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
      description: `Curated ${name.toLowerCase()} collection.`,
      image: "",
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

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create category.";
    const statusCode = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { readCatalog, slugify, writeCatalog } from "@/lib/server/catalog-store";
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
      image: "/images/collection_sarees_1785319884762.png",
    };

    catalog.categories.push(category);
    await writeCatalog(catalog);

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
  } catch {
    return NextResponse.json({ error: "Failed to create category." }, { status: 400 });
  }
}

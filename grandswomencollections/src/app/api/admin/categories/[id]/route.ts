import { NextResponse } from "next/server";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { deleteCategory, readCatalog, saveCategory } from "@/lib/server/catalog-store";
import { isSameOrigin } from "@/lib/server/security";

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
      action: "category.update",
      resource: "/api/admin/categories/[id]",
      outcome: "denied",
    });
    return unauthorized;
  }

  const { id } = await context.params;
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
    const existing = catalog.categories.find((c) => c.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const duplicate = catalog.categories.some(
      (cat) => cat.id !== id && cat.title.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      return NextResponse.json({ error: `A category named "${name}" already exists.` }, { status: 409 });
    }

    const updated = { ...existing, title: name };
    await saveCategory(updated);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "category.update",
      resource: `/api/admin/categories/${id}`,
      outcome: "success",
    });

    return NextResponse.json({ category: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to rename category.";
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
      action: "category.delete",
      resource: "/api/admin/categories/[id]",
      outcome: "denied",
    });
    return unauthorized;
  }

  const { id } = await context.params;
  try {
    const catalog = await readCatalog();
    const category = catalog.categories.find((c) => c.id === id);
    if (!category) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const usedCount = catalog.products.filter((p) => p.category === category.slug).length;
    if (usedCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${category.title}" because ${usedCount} saree${usedCount === 1 ? "" : "s"} use it. Move or delete those sarees first.`,
        },
        { status: 409 },
      );
    }

    await deleteCategory(id);

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "category.delete",
      resource: `/api/admin/categories/${id}`,
      outcome: "success",
    });

    return NextResponse.json({ deletedId: id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete category.";
    const statusCode = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

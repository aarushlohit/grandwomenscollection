import { NextResponse } from "next/server";
import { getAdminSession, refreshAdminSessionCookie, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { deleteCategory, readCatalog, saveCategory } from "@/lib/server/catalog-store";
import { isSafeImageUrl, isSameOrigin, isValidResourceId } from "@/lib/server/security";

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
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid category id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      image?: string;
    };
    const catalog = await readCatalog();
    const existing = catalog.categories.find((c) => c.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const name = body?.name !== undefined ? String(body.name).trim() : existing.title;
    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Please enter a category name (at least 2 characters)." }, { status: 400 });
    }
    if (name.length > 60) {
      return NextResponse.json({ error: "Category name must be 60 characters or fewer." }, { status: 400 });
    }

    const description =
      body?.description !== undefined
        ? String(body.description).trim().slice(0, 200)
        : existing.description;

    let image = existing.image;
    if (body?.image !== undefined) {
      const candidate = String(body.image).trim();
      if (!isSafeImageUrl(candidate)) {
        return NextResponse.json({ error: "Invalid cover image URL." }, { status: 400 });
      }
      image = candidate;
    }

    const duplicate = catalog.categories.some(
      (cat) => cat.id !== id && cat.title.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      return NextResponse.json({ error: `A category named "${name}" already exists.` }, { status: 409 });
    }

    const updated = { ...existing, title: name, description, image };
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

    const res = NextResponse.json({ category: updated });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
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
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid category id." }, { status: 400 });
  }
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

    const res = NextResponse.json({ deletedId: id });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete category.";
    const statusCode = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}

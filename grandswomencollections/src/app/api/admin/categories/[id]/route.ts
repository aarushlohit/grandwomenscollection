import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { readCatalog, writeCatalog } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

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
    const index = catalog.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const duplicate = catalog.categories.some(
      (cat) => cat.id !== id && cat.title.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      return NextResponse.json({ error: `A category named "${name}" already exists.` }, { status: 409 });
    }

    catalog.categories[index] = {
      ...catalog.categories[index],
      title: name,
    };
    await writeCatalog(catalog);

    return NextResponse.json({ category: catalog.categories[index] });
  } catch {
    return NextResponse.json({ error: "Failed to rename category." }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  try {
    const catalog = await readCatalog();
    const index = catalog.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const category = catalog.categories[index];
    const usedCount = catalog.products.filter((p) => p.category === category.slug).length;
    if (usedCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${category.title}" because ${usedCount} saree${usedCount === 1 ? "" : "s"} use it. Move or delete those sarees first.`,
        },
        { status: 409 },
      );
    }

    catalog.categories.splice(index, 1);
    await writeCatalog(catalog);

    return NextResponse.json({ deletedId: id });
  } catch {
    return NextResponse.json({ error: "Failed to delete category." }, { status: 500 });
  }
}

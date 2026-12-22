import { NextResponse } from "next/server";
import { readCatalog } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await readCatalog();
    const publishedProducts = data.products.filter((product) => product.status !== "draft");
    return NextResponse.json(
      { products: publishedProducts, categories: data.categories },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load catalog." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { readCatalog } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const data = await readCatalog();
    const publishedProducts = data.products.filter((product) => product.status !== "draft");
    const isAdminBypass = new URL(request.url).searchParams.has("t");
    return NextResponse.json(
      { products: publishedProducts, categories: data.categories },
      {
        headers: isAdminBypass
          ? { "Cache-Control": "no-store, max-age=0" }
          : {
              "Cache-Control": "public, max-age=30, s-maxage=300, stale-while-revalidate=3600",
              "CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
            },
      },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load catalog." }, { status: 500 });
  }
}

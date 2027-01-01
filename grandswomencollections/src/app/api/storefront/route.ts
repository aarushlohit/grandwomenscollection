import { NextResponse } from "next/server";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const storefront = await readStorefrontConfig();
    const isAdminBypass = new URL(request.url).searchParams.has("t");
    return NextResponse.json(
      { storefront },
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
    return NextResponse.json({ error: "Unable to load storefront settings." }, { status: 500 });
  }
}

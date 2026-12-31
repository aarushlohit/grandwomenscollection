import { NextResponse } from "next/server";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const storefront = await readStorefrontConfig();
    return NextResponse.json(
      { storefront },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load storefront settings." }, { status: 500 });
  }
}

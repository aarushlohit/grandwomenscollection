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
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load storefront settings." }, { status: 500 });
  }
}

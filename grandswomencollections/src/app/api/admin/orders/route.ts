import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { readAllOrdersForAdmin } from "@/lib/server/order-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  try {
    const orders = await readAllOrdersForAdmin(150);
    return NextResponse.json({ orders }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[admin/orders GET] Failed:", err);
    return NextResponse.json({ error: "Unable to load orders." }, { status: 500 });
  }
}

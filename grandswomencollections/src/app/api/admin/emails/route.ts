import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { listEmailDrafts } from "@/lib/server/email-drafts";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  try {
    const drafts = await listEmailDrafts(150);
    return NextResponse.json({ drafts }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[admin/emails GET] Failed:", err);
    return NextResponse.json({ error: "Unable to load email drafts." }, { status: 500 });
  }
}

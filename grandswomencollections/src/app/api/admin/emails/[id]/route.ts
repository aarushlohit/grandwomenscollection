import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { updateEmailDraftStatus } from "@/lib/server/email-drafts";
import { isSameOrigin, isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["draft", "sent", "dismissed"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id } = await context.params;
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid draft ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }
    await updateEmailDraftStatus(id, { status: parsed.data.status });
    return NextResponse.json({ ok: true, status: parsed.data.status });
  } catch (err) {
    console.error("[admin/emails PATCH] Failed:", err);
    return NextResponse.json({ error: "Unable to update draft." }, { status: 500 });
  }
}

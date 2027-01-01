import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { isSameOrigin, isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const crmSchema = z.object({
  tags: z.array(z.string().trim().min(1).max(24)).max(10).optional().default([]),
  notes: z.string().trim().max(2000).optional().default(""),
  followUpAt: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD date format")
    .optional()
    .default(""),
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
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid customer ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = crmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid CRM payload." }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    // Stored in dedicated `customerNotes/{uid}` (strictly admin-only via default-deny rules).
    await db.collection("customerNotes").doc(id).set(
      {
        tags: [...new Set(parsed.data.tags)],
        notes: parsed.data.notes,
        followUpAt: parsed.data.followUpAt,
        updatedBy: session.email,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    await recordAuditEvent({
      request,
      actorEmail: session.email,
      role: session.role,
      action: "admin.customer.crm_update",
      resource: `customerNotes/${id}`,
      outcome: "success",
    });

    return NextResponse.json({ ok: true, ...parsed.data });
  } catch (err) {
    console.error("[admin/customers PATCH] Failed:", err);
    return NextResponse.json({ error: "Unable to save CRM notes." }, { status: 500 });
  }
}

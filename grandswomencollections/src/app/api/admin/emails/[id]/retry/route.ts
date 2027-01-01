import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getEmailDraftById, updateEmailDraftStatus } from "@/lib/server/email-drafts";
import { sendTransactionalEmailWithFallback } from "@/lib/server/email";
import { generateInvoicePdf } from "@/lib/server/invoice-pdf";
import { normalizeOrderDoc } from "@/lib/server/order-service";
import { isSameOrigin, isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function POST(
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
    const draft = await getEmailDraftById(id);
    if (!draft) {
      return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    }

    let attachments: Array<{ filename: string; contentBase64: string }> | undefined;
    if (draft.kind === "invoice" && draft.orderId) {
      const db = getAdminDb();
      if (db) {
        const snap = await db.collection("orders").doc(draft.orderId).get();
        if (snap.exists) {
          const order = normalizeOrderDoc(snap.id, snap.data() as Record<string, unknown>);
          const pdf = await generateInvoicePdf(order);
          attachments = [
            {
              filename: `GWC-Invoice-${(order.invoiceNumber || order.id).replaceAll("/", "-")}.pdf`,
              contentBase64: Buffer.from(pdf).toString("base64"),
            },
          ];
        }
      }
    }

    const result = await sendTransactionalEmailWithFallback({
      orderId: draft.orderId,
      invoiceNumber: draft.invoiceNumber,
      kind: draft.kind,
      to: draft.to,
      subject: draft.subject,
      html: draft.bodyHtml,
      text: draft.bodyText,
      attachments,
      saveDraftOnFailure: false,
    });

    if (result.sent) {
      await updateEmailDraftStatus(id, {
        status: "sent",
        failureReason: "",
        providerTried: result.provider,
        incrementAttempt: true,
      });
      return NextResponse.json({ sent: true, provider: result.provider });
    }

    await updateEmailDraftStatus(id, {
      status: "draft",
      failureReason: result.error || "Send failed",
      incrementAttempt: true,
    });
    return NextResponse.json(
      { sent: false, error: result.error || "Providers still unavailable. Use Download PDF + Mail App." },
      { status: 502 },
    );
  } catch (err) {
    console.error("[admin/emails/retry] Failed:", err);
    return NextResponse.json({ error: "Retry failed." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getAdminSession } from "@/lib/server/admin-auth";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import { generateInvoicePdf } from "@/lib/server/invoice-pdf";
import { normalizeOrderDoc } from "@/lib/server/order-service";
import { isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isValidResourceId(id)) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  const [adminSession, customer] = await Promise.all([
    getAdminSession(),
    verifyCustomerRequest(request, { checkRevoked: false }),
  ]);

  if (!adminSession && !customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Invoice service unavailable." }, { status: 503 });
  }

  try {
    const snap = await db.collection("orders").doc(id).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    const order = normalizeOrderDoc(snap.id, snap.data() as Record<string, unknown>);
    if (!adminSession && order.userId !== customer?.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const pdfBytes = await generateInvoicePdf(order);
    const filename = `GWC-Invoice-${(order.invoiceNumber || order.id).replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[orders/invoice] PDF error:", err);
    return NextResponse.json({ error: "Unable to generate invoice PDF." }, { status: 500 });
  }
}

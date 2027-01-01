import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { getAdminDb } from "@/lib/server/firebase-admin";
import {
  fetchRecentRazorpayPayments,
  isRazorpayConfigured,
} from "@/lib/server/razorpay";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { configured: false, payments: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const payments = await fetchRecentRazorpayPayments(30);
    const db = getAdminDb();

    const byPaymentId = new Map<string, { orderId: string; status: string; paymentStatus: string; invoiceNumber?: string }>();
    const byRazorpayOrderId = new Map<string, { orderId: string; status: string; paymentStatus: string; invoiceNumber?: string }>();

    if (db) {
      const snap = await db.collection("orders").orderBy("createdAt", "desc").limit(150).get();
      for (const doc of snap.docs) {
        const d = doc.data() as Record<string, unknown>;
        const summary = {
          orderId: doc.id,
          status: typeof d.status === "string" ? d.status : "",
          paymentStatus: typeof d.paymentStatus === "string" ? d.paymentStatus : "",
          ...(typeof d.invoiceNumber === "string" ? { invoiceNumber: d.invoiceNumber } : {}),
        };
        if (typeof d.razorpayPaymentId === "string" && d.razorpayPaymentId) {
          byPaymentId.set(d.razorpayPaymentId, summary);
        }
        if (typeof d.razorpayOrderId === "string" && d.razorpayOrderId) {
          byRazorpayOrderId.set(d.razorpayOrderId, summary);
        }
      }
    }

    const enriched = payments.map((p) => {
      const matched = byPaymentId.get(p.id) ?? (p.order_id ? byRazorpayOrderId.get(p.order_id) : undefined);
      const isCapturedUnsynced =
        (p.status === "captured" || p.status === "authorized") &&
        (!matched || matched.paymentStatus === "pending" || matched.paymentStatus === "failed");
      const remainingRefundablePaise = Math.max(0, p.amount - (p.amount_refunded || 0));
      return {
        id: p.id,
        razorpayOrderId: p.order_id || null,
        amountPaise: p.amount,
        refundedPaise: p.amount_refunded || 0,
        remainingRefundablePaise,
        status: p.status,
        method: p.method || "unknown",
        email: p.email || "",
        contact: p.contact || "",
        errorDescription: p.error_description || "",
        createdAt: new Date(p.created_at * 1000).toISOString(),
        matchedOrder: matched || null,
        needsAttention: isCapturedUnsynced && remainingRefundablePaise > 0,
      };
    });

    return NextResponse.json(
      { configured: true, payments: enriched },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[admin/razorpay/payments GET] Failed:", err);
    return NextResponse.json(
      { configured: true, error: err instanceof Error ? err.message : "Could not fetch Razorpay payments.", payments: [] },
      { status: 502 },
    );
  }
}

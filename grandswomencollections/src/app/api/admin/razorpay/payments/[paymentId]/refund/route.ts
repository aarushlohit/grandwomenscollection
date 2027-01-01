import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { recordRefundInFirestore } from "@/lib/server/order-service";
import {
  fetchRazorpayPayment,
  isRazorpayConfigured,
  issueRazorpayRefund,
} from "@/lib/server/razorpay";
import { isSameOrigin } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  amountInr: z.number().positive().max(10_000_000).optional(),
  reason: z.string().trim().min(3).max(200),
  speed: z.enum(["normal", "optimum"]).optional().default("normal"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ paymentId: string }> },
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

  const { paymentId } = await context.params;
  if (!/^pay_[a-zA-Z0-9]{6,40}$/.test(paymentId)) {
    return NextResponse.json({ error: "Invalid Razorpay payment ID." }, { status: 400 });
  }
  if (!isRazorpayConfigured()) {
    return NextResponse.json({ error: "Razorpay keys are not configured." }, { status: 503 });
  }

  const db = getAdminDb();
  const lockRef = db ? db.collection("refundLocks").doc(paymentId) : null;
  let lockAcquired = false;

  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Provide a valid amount and reason (min 3 characters)." }, { status: 400 });
    }

    if (db && lockRef) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(lockRef);
        const nowMs = Date.now();
        const lockUntil = snap.exists && typeof snap.data()?.untilMs === "number" ? (snap.data()?.untilMs as number) : 0;
        if (lockUntil > nowMs) {
          throw new Error("REFUND_IN_PROGRESS");
        }
        tx.set(lockRef, { untilMs: nowMs + 25_000, by: session.email });
      });
      lockAcquired = true;
    }

    const payment = await fetchRazorpayPayment(paymentId);
    if (payment.status === "failed") {
      return NextResponse.json(
        { error: "This payment failed at the bank/UPI gateway and was not captured. Razorpay automatically reverses debits within 5–7 days." },
        { status: 400 },
      );
    }

    const remainingPaise = Math.max(0, payment.amount - (payment.amount_refunded || 0));
    if (remainingPaise <= 0) {
      return NextResponse.json({ error: "This payment is already fully refunded in Razorpay." }, { status: 400 });
    }

    const requestedPaise =
      parsed.data.amountInr !== undefined
        ? Math.round(parsed.data.amountInr * 100)
        : remainingPaise;
    if (requestedPaise <= 0 || requestedPaise > remainingPaise) {
      return NextResponse.json(
        { error: `Amount exceeds remaining refundable balance (INR ${(remainingPaise / 100).toFixed(2)}).` },
        { status: 400 },
      );
    }

    const refund = await issueRazorpayRefund({
      paymentId,
      amountPaise: requestedPaise,
      speed: parsed.data.speed,
      receipt: `direct-${paymentId.slice(-12)}-${Date.now()}`.slice(0, 40),
      notes: {
        reason: parsed.data.reason,
        issuedBy: session.email,
        mode: "direct-payment-refund",
      },
    });

    // If a matching order doc exists in Firestore, sync the refund cleanly onto it.
    let syncedOrderId: string | null = null;
    if (db) {
      const snap = await db
        .collection("orders")
        .where("razorpayPaymentId", "==", paymentId)
        .limit(1)
        .get();
      let targetDoc = snap.empty ? null : snap.docs[0];
      if (!targetDoc && payment.order_id) {
        const byOrder = await db
          .collection("orders")
          .where("razorpayOrderId", "==", payment.order_id)
          .limit(1)
          .get();
        if (!byOrder.empty) targetDoc = byOrder.docs[0];
      }
      if (targetDoc) {
        syncedOrderId = targetDoc.id;
        await targetDoc.ref.set({ razorpayPaymentId: paymentId }, { merge: true });
        await recordRefundInFirestore({
          orderId: targetDoc.id,
          refund: {
            id: refund.id,
            razorpayRefundId: refund.id,
            amountPaise: requestedPaise,
            reason: parsed.data.reason,
            status: refund.status === "processed" ? "processed" : "pending",
            createdAt: new Date().toISOString(),
            createdBy: session.email,
          },
        });
      }
    }

    await recordAuditEvent({
      request,
      actorEmail: session.email,
      role: session.role,
      action: "admin.razorpay.direct_refund",
      resource: `payments/${paymentId}`,
      outcome: "success",
      details: { amountPaise: requestedPaise, refundId: refund.id, syncedOrderId },
    });

    return NextResponse.json(
      { ok: true, refundId: refund.id, status: refund.status, syncedOrderId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Direct Razorpay refund failed.";
    if (message === "REFUND_IN_PROGRESS") {
      return NextResponse.json(
        { error: "A refund for this payment is already in progress. Please wait a few seconds." },
        { status: 409 },
      );
    }
    console.error("[admin/razorpay/refund] Error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (lockAcquired && lockRef) {
      await lockRef.set({ untilMs: 0 }, { merge: true }).catch(() => {});
    }
  }
}

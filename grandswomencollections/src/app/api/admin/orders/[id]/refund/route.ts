import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { normalizeOrderDoc, recordRefundInFirestore } from "@/lib/server/order-service";
import {
  fetchRazorpayOrderPayments,
  isRazorpayConfigured,
  issueRazorpayRefund,
} from "@/lib/server/razorpay";
import { isSameOrigin, isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const refundSchema = z.object({
  amountInr: z.number().positive().max(10_000_000).optional(),
  reason: z.string().trim().min(3).max(200),
  speed: z.enum(["normal", "optimum"]).optional().default("normal"),
  manualOnly: z.boolean().optional().default(false),
});

export async function POST(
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
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  const orderRef = db.collection("orders").doc(id);
  let lockAcquired = false;

  try {
    const body = await request.json();
    const parsed = refundSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid refund amount and reason (min 3 characters)." },
        { status: 400 },
      );
    }

    // Acquire a short transactional lock so rapid double-clicks cannot issue two Razorpay refunds.
    const lockedOrder = await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) return null;
      const data = snap.data() as Record<string, unknown>;
      const nowMs = Date.now();
      const lockUntil = typeof data.refundLockUntilMs === "number" ? data.refundLockUntilMs : 0;
      if (lockUntil > nowMs) {
        throw new Error("REFUND_IN_PROGRESS");
      }
      tx.set(orderRef, { refundLockUntilMs: nowMs + 25_000 }, { merge: true });
      return normalizeOrderDoc(snap.id, data);
    });

    if (!lockedOrder) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    lockAcquired = true;

    const remainingPaise = Math.max(0, lockedOrder.amountPaise - lockedOrder.refundedAmountPaise);
    if (remainingPaise <= 0) {
      return NextResponse.json({ error: "This order has already been fully refunded." }, { status: 400 });
    }

    const requestedPaise =
      parsed.data.amountInr !== undefined
        ? Math.round(parsed.data.amountInr * 100)
        : remainingPaise;
    if (requestedPaise <= 0 || requestedPaise > remainingPaise) {
      return NextResponse.json(
        {
          error: `Refund amount cannot exceed remaining balance of INR ${(remainingPaise / 100).toFixed(2)}.`,
        },
        { status: 400 },
      );
    }

    // Auto-discover captured payment from Razorpay even if client closed tab before /verify ran.
    let targetPaymentId = lockedOrder.razorpayPaymentId;
    if (!targetPaymentId && lockedOrder.razorpayOrderId && !parsed.data.manualOnly && isRazorpayConfigured()) {
      const attempts = await fetchRazorpayOrderPayments(lockedOrder.razorpayOrderId);
      const captured = attempts.find((p) => p.status === "captured" || p.status === "partially_refunded");
      if (captured) {
        targetPaymentId = captured.id;
      }
    }

    const isRazorpayOrder = Boolean(targetPaymentId) && !parsed.data.manualOnly;
    let razorpayRefundId: string | undefined;
    let refundStatus: "pending" | "processed" | "manual" = "manual";

    if (
      !isRazorpayOrder &&
      lockedOrder.paymentStatus !== "paid" &&
      lockedOrder.paymentStatus !== "partially_refunded"
    ) {
      return NextResponse.json(
        {
          error:
            "This order is not marked paid yet and has no captured Razorpay payment. Mark it paid only after verifying receipt before recording a refund.",
        },
        { status: 400 },
      );
    }

    if (isRazorpayOrder) {
      if (!isRazorpayConfigured()) {
        return NextResponse.json(
          {
            error:
              "Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or record a manual refund.",
          },
          { status: 503 },
        );
      }
      const rzpRefund = await issueRazorpayRefund({
        paymentId: targetPaymentId!,
        amountPaise: requestedPaise,
        speed: parsed.data.speed,
        // Deterministic receipt prevents duplicate refunds if Firestore fails after Razorpay succeeds.
        receipt: `${lockedOrder.id}-r${lockedOrder.refunds.length}-${requestedPaise}`.slice(0, 40),
        notes: {
          orderId: lockedOrder.id,
          reason: parsed.data.reason,
          issuedBy: session.email,
        },
      });
      razorpayRefundId = rzpRefund.id;
      refundStatus = rzpRefund.status === "processed" ? "processed" : "pending";
      // Ensure discovered paymentId is saved on the order doc.
      if (!lockedOrder.razorpayPaymentId) {
        await orderRef.set({ razorpayPaymentId: targetPaymentId }, { merge: true });
      }
    }

    const refundRecord = {
      id: razorpayRefundId || `man_${crypto.randomBytes(6).toString("hex")}`,
      ...(razorpayRefundId ? { razorpayRefundId } : {}),
      amountPaise: requestedPaise,
      reason: parsed.data.reason,
      status: refundStatus,
      createdAt: new Date().toISOString(),
      createdBy: session.email,
    };

    const updatedOrder = await recordRefundInFirestore({
      orderId: id,
      refund: refundRecord,
    });

    await recordAuditEvent({
      request,
      actorEmail: session.email,
      role: session.role,
      action: "admin.order.refund",
      resource: `orders/${id}`,
      outcome: "success",
      details: {
        amountPaise: requestedPaise,
        mode: isRazorpayOrder ? "razorpay" : "manual",
        refundId: refundRecord.id,
      },
    });

    return NextResponse.json(
      { order: updatedOrder, refund: refundRecord },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Refund failed.";
    if (message === "REFUND_IN_PROGRESS") {
      return NextResponse.json(
        { error: "A refund is already being processed for this order. Please wait a few seconds." },
        { status: 409 },
      );
    }
    console.error("[admin/orders/refund] Error:", err);
    return NextResponse.json(
      { error: "Unable to process refund right now. Please check Razorpay Dashboard before retrying." },
      { status: 500 },
    );
  } finally {
    if (lockAcquired) {
      await orderRef.set({ refundLockUntilMs: 0 }, { merge: true }).catch(() => {});
    }
  }
}

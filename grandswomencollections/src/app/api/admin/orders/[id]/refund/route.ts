import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { normalizeOrderDoc, recordRefundInFirestore } from "@/lib/server/order-service";
import { isRazorpayConfigured, issueRazorpayRefund } from "@/lib/server/razorpay";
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

  try {
    const body = await request.json();
    const parsed = refundSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid refund amount and reason (min 3 characters)." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    const snap = await db.collection("orders").doc(id).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    const order = normalizeOrderDoc(snap.id, snap.data() as Record<string, unknown>);
    const remainingPaise = Math.max(0, order.amountPaise - order.refundedAmountPaise);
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

    const isRazorpayOrder = Boolean(order.razorpayPaymentId) && !parsed.data.manualOnly;
    let razorpayRefundId: string | undefined;
    let refundStatus: "pending" | "processed" | "manual" = "manual";

    if (isRazorpayOrder) {
      if (!isRazorpayConfigured()) {
        return NextResponse.json(
          {
            error:
              "Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or toggle manual refund record.",
          },
          { status: 503 },
        );
      }
      const rzpRefund = await issueRazorpayRefund({
        paymentId: order.razorpayPaymentId!,
        amountPaise: requestedPaise,
        speed: parsed.data.speed,
        receipt: `${order.id}-${Date.now()}`.slice(0, 40),
        notes: {
          orderId: order.id,
          reason: parsed.data.reason,
          issuedBy: session.email,
        },
      });
      razorpayRefundId = rzpRefund.id;
      refundStatus = rzpRefund.status === "processed" ? "processed" : "pending";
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
    console.error("[admin/orders/refund] Error:", err);
    const message = err instanceof Error ? err.message : "Refund failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

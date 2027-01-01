import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import {
  finalizePaidOrder,
  findOrderByRazorpayOrderId,
  recordRefundInFirestore,
} from "@/lib/server/order-service";
import { verifyRazorpayWebhookSignature } from "@/lib/server/razorpay";

export const dynamic = "force-dynamic";

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        error_description?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
        notes?: Record<string, string>;
      };
    };
  };
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 256_000) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  let payload: RazorpayWebhookBody;
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const event = payload.event ?? "";
  try {
    if (event === "payment.captured" || event === "order.paid") {
      const paymentEntity = payload.payload?.payment?.entity;
      const rzpOrderId = paymentEntity?.order_id ?? payload.payload?.order?.entity?.id;
      const rzpPaymentId = paymentEntity?.id;
      if (rzpOrderId && rzpPaymentId) {
        const order = await findOrderByRazorpayOrderId(rzpOrderId);
        if (order) {
          // Verify captured amount and currency match the authoritative server-computed order total.
          const capturedAmount = paymentEntity?.amount;
          const capturedCurrency = paymentEntity?.currency;
          if (
            typeof capturedAmount === "number" &&
            capturedAmount !== order.amountPaise
          ) {
            console.error("[razorpay/webhook] Amount mismatch", {
              orderId: order.id,
              expected: order.amountPaise,
              got: capturedAmount,
            });
            return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
          }
          if (capturedCurrency && capturedCurrency.toUpperCase() !== "INR") {
            return NextResponse.json({ error: "Unexpected payment currency." }, { status: 400 });
          }
          await finalizePaidOrder({
            orderId: order.id,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            clearCustomerCart: true,
          });
        }
      }
    } else if (event === "payment.failed") {
      const rzpOrderId = payload.payload?.payment?.entity?.order_id;
      if (rzpOrderId) {
        const order = await findOrderByRazorpayOrderId(rzpOrderId);
        const db = getAdminDb();
        if (order && db && order.paymentStatus === "pending") {
          await db.collection("orders").doc(order.id).set(
            {
              paymentStatus: "failed",
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        }
      }
    } else if (event === "refund.processed" || event === "refund.created" || event === "refund.failed") {
      const refundEntity = payload.payload?.refund?.entity;
      const db = getAdminDb();
      if (
        db &&
        refundEntity?.id &&
        /^rfnd_[a-zA-Z0-9]{4,40}$/.test(refundEntity.id) &&
        refundEntity?.payment_id &&
        typeof refundEntity.amount === "number" &&
        Number.isFinite(refundEntity.amount) &&
        refundEntity.amount > 0
      ) {
        const snap = await db
          .collection("orders")
          .where("razorpayPaymentId", "==", refundEntity.payment_id)
          .limit(1)
          .get();
        if (!snap.empty) {
          const orderDoc = snap.docs[0];
          const mappedStatus =
            event === "refund.failed"
              ? "failed"
              : event === "refund.processed"
                ? "processed"
                : "pending";
          if (mappedStatus === "failed") {
            // Recompute refundedAmountPaise excluding the failed refund so order state stays accurate.
            await db.runTransaction(async (tx) => {
              const fresh = await tx.get(orderDoc.ref);
              if (!fresh.exists) return;
              const d = fresh.data() as Record<string, unknown>;
              const list = Array.isArray(d.refunds) ? (d.refunds as Array<Record<string, unknown>>) : [];
              const nextRefunds = list.map((r) =>
                r.razorpayRefundId === refundEntity.id ? { ...r, status: "failed" } : r,
              );
              const validRefunded = nextRefunds.reduce(
                (sum, r) => sum + (r.status !== "failed" && typeof r.amountPaise === "number" ? r.amountPaise : 0),
                0,
              );
              const totalPaise = typeof d.amountPaise === "number" ? d.amountPaise : 0;
              const nextPaymentStatus =
                validRefunded <= 0
                  ? "paid"
                  : totalPaise > 0 && validRefunded >= totalPaise
                    ? "refunded"
                    : "partially_refunded";
              const nextStatus =
                d.status === "refunded" && nextPaymentStatus !== "refunded"
                  ? "confirmed"
                  : d.status;
              tx.set(
                orderDoc.ref,
                {
                  status: nextStatus,
                  refunds: nextRefunds,
                  refundedAmountPaise: validRefunded,
                  paymentStatus: nextPaymentStatus,
                  updatedAt: FieldValue.serverTimestamp(),
                },
                { merge: true },
              );
            });
          } else {
            await recordRefundInFirestore({
              orderId: orderDoc.id,
              refund: {
                id: refundEntity.id,
                razorpayRefundId: refundEntity.id,
                amountPaise: Math.round(refundEntity.amount),
                reason: refundEntity.notes?.reason || "Refund via Razorpay",
                status: mappedStatus,
                createdAt: new Date().toISOString(),
                createdBy: "razorpay-webhook",
              },
            });
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[razorpay/webhook] Handler failed:", err);
    return NextResponse.json({ error: "Webhook processing error." }, { status: 500 });
  }
}

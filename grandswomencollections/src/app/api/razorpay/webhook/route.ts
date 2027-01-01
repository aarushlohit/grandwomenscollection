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
      const rzpOrderId =
        payload.payload?.payment?.entity?.order_id ?? payload.payload?.order?.entity?.id;
      const rzpPaymentId = payload.payload?.payment?.entity?.id;
      if (rzpOrderId && rzpPaymentId) {
        const order = await findOrderByRazorpayOrderId(rzpOrderId);
        if (order) {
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
      if (db && refundEntity?.id && refundEntity?.payment_id && typeof refundEntity.amount === "number") {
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
          if (mappedStatus !== "failed") {
            await recordRefundInFirestore({
              orderId: orderDoc.id,
              refund: {
                id: refundEntity.id,
                razorpayRefundId: refundEntity.id,
                amountPaise: refundEntity.amount,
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

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import { finalizePaidOrder } from "@/lib/server/order-service";
import { verifyRazorpayPaymentSignature } from "@/lib/server/razorpay";
import { isSameOrigin } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const verifySchema = z.object({
  orderId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  razorpay_order_id: z.string().trim().min(1).max(128),
  razorpay_payment_id: z.string().trim().min(1).max(128),
  razorpay_signature: z.string().trim().min(1).max(256),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const customer = await verifyCustomerRequest(request, { checkRevoked: false });
  if (!customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment verification payload." }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: "Order service unavailable." }, { status: 503 });
    }

    const snap = await db.collection("orders").doc(parsed.data.orderId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    const orderData = snap.data() as Record<string, unknown>;
    if (orderData.userId !== customer.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (orderData.razorpayOrderId !== parsed.data.razorpay_order_id) {
      return NextResponse.json({ error: "Payment order mismatch." }, { status: 400 });
    }

    const valid = verifyRazorpayPaymentSignature({
      razorpayOrderId: parsed.data.razorpay_order_id,
      razorpayPaymentId: parsed.data.razorpay_payment_id,
      razorpaySignature: parsed.data.razorpay_signature,
    });
    if (!valid) {
      return NextResponse.json({ error: "Invalid payment signature." }, { status: 400 });
    }

    const { order } = await finalizePaidOrder({
      orderId: parsed.data.orderId,
      razorpayOrderId: parsed.data.razorpay_order_id,
      razorpayPaymentId: parsed.data.razorpay_payment_id,
      clearCustomerCart: true,
    });

    return NextResponse.json(
      {
        verified: true,
        orderId: order.id,
        invoiceNumber: order.invoiceNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[razorpay/verify] Error:", err);
    return NextResponse.json({ error: "Payment verification failed." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getProductsByIds } from "@/lib/server/catalog-store";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import { ensureUserProfile } from "@/lib/server/cart-store";
import {
  RazorpayApiError,
  createRazorpayOrder,
  getRazorpayPublicKeyId,
  isRazorpayConfigured,
} from "@/lib/server/razorpay";
import {
  checkRateLimit,
  getClientIp,
  hashIdentifier,
  recordRateLimitFailure,
} from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import { verifyTurnstileToken } from "@/lib/server/turnstile";
import { calculateShipping } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
        quantity: z.number().int().min(1).max(20),
        size: z.string().trim().min(1).max(32),
        color: z.string().trim().min(1).max(40),
      }),
    )
    .min(1)
    .max(30),
  customer: z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(10).max(20),
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/),
  }),
  couponCode: z.string().trim().max(40).optional().default(""),
  saveAddress: z.boolean().optional().default(true),
  "cf-turnstile-response": z.string().max(2048).optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const customerAuth = await verifyCustomerRequest(request, { checkRevoked: false });
  if (!customerAuth) {
    return NextResponse.json({ error: "Please sign in to pay online." }, { status: 401 });
  }

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        error:
          "Online Razorpay payments are not enabled yet (add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET). Please use Order on WhatsApp for now.",
        code: "RAZORPAY_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  const ipKey = `rzp_ord:${hashIdentifier(getClientIp(request))}`;
  const userKey = `rzp_uid:${hashIdentifier(customerAuth.uid)}`;
  const limit = await checkRateLimit([ipKey, userKey], 20);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment attempts. Please wait a moment and try again." },
      { status: 429 },
    );
  }

  try {
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      await recordRateLimitFailure([ipKey], 20);
      return NextResponse.json({ error: "Please complete all delivery details accurately." }, { status: 400 });
    }

    const botCheck = await verifyTurnstileToken({
      request,
      token: parsed.data["cf-turnstile-response"],
      expectedAction: "checkout",
    });
    if (!botCheck.ok) {
      return NextResponse.json(
        { error: "Please complete the bot check before paying online." },
        { status: 403 },
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: "Order service is temporarily unavailable." }, { status: 503 });
    }

    // Recompute prices strictly from live uncached Firestore docs.
    const productMap = await getProductsByIds(parsed.data.items.map((item) => item.productId));
    const pricedItems = parsed.data.items
      .map((item) => {
        const product = productMap.get(item.productId);
        if (!product || product.status === "draft") return null;
        return {
          productId: product.id,
          title: product.title,
          slug: product.slug,
          image: product.images[0]?.url ?? "",
          quantity: item.quantity,
          size: item.size,
          color: item.color,
          pricePaise: Math.round(product.price * 100),
          lineTotalPaise: Math.round(product.price * item.quantity * 100),
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    if (pricedItems.length === 0) {
      return NextResponse.json(
        { error: "None of the selected pieces are currently available." },
        { status: 400 },
      );
    }

    const subtotalInr = pricedItems.reduce((sum, item) => sum + item.lineTotalPaise / 100, 0);
    const shippingInr = calculateShipping(subtotalInr);
    const totalInr = subtotalInr + shippingInr;
    const totalPaise = Math.round(totalInr * 100);
    if (!Number.isFinite(totalPaise) || totalPaise < 100) {
      return NextResponse.json(
        { error: "Minimum online payment amount is ₹1.00 (100 paise)." },
        { status: 400 },
      );
    }

    const ref = db.collection("orders").doc();
    const razorpayOrder = await createRazorpayOrder({
      amountPaise: totalPaise,
      currency: "INR",
      receipt: ref.id,
      notes: {
        orderId: ref.id,
        userId: customerAuth.uid,
      },
    });

    const nowIso = new Date().toISOString();
    await ref.set({
      userId: customerAuth.uid,
      customerEmail: customerAuth.email ?? "",
      channel: "razorpay",
      status: "pending_payment",
      paymentStatus: "pending",
      razorpayOrderId: razorpayOrder.id,
      currency: "INR",
      items: pricedItems,
      subtotalPaise: Math.round(subtotalInr * 100),
      shippingPaise: Math.round(shippingInr * 100),
      amountPaise: totalPaise,
      refundedAmountPaise: 0,
      refunds: [],
      couponCode: parsed.data.couponCode ? parsed.data.couponCode.toUpperCase() : null,
      shippingAddress: parsed.data.customer,
      tracking: {
        events: [
          {
            status: "pending_payment",
            title: "Order initiated (awaiting payment)",
            at: nowIso,
          },
        ],
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (parsed.data.saveAddress) {
      await ensureUserProfile(customerAuth, {
        displayName: parsed.data.customer.name,
        phone: parsed.data.customer.phone,
        defaultAddress: parsed.data.customer,
      });
    }

    return NextResponse.json(
      {
        orderId: ref.id,
        razorpayOrderId: razorpayOrder.id,
        keyId: getRazorpayPublicKeyId(),
        amountPaise: totalPaise,
        currency: "INR",
        subtotalInr,
        shippingInr,
        totalInr,
        prefill: {
          name: parsed.data.customer.name,
          email: customerAuth.email ?? "",
          contact: parsed.data.customer.phone,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof RazorpayApiError && err.status === 401) {
      console.error("[razorpay/order] Gateway auth failed (401)");
      return NextResponse.json(
        { error: "Payment gateway authentication failed. Please use Order on WhatsApp while we fix this." },
        { status: 401 },
      );
    }
    console.error("[razorpay/order] Error:", err);
    return NextResponse.json(
      { error: "Unable to initiate online payment right now. You can also order via WhatsApp." },
      { status: 500 },
    );
  }
}

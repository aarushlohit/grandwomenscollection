import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getProductsByIds } from "@/lib/server/catalog-store";
import { checkRateLimit, getClientIp, hashIdentifier, recordRateLimitFailure } from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import { calculateShipping } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const whatsappOrderSchema = z.object({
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
  customer: z
    .object({
      name: z.string().trim().max(120).optional().default(""),
      phone: z.string().trim().max(20).optional().default(""),
      line1: z.string().trim().max(200).optional().default(""),
      line2: z.string().trim().max(200).optional().default(""),
      city: z.string().trim().max(100).optional().default(""),
      state: z.string().trim().max(100).optional().default(""),
      postalCode: z.string().trim().max(12).optional().default(""),
    })
    .optional(),
  couponCode: z.string().trim().max(40).optional().default(""),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const ipKey = `wa:${hashIdentifier(getClientIp(request))}`;
  const limit = await checkRateLimit([ipKey], 15);
  if (!limit.allowed) {
    return NextResponse.json({ orderId: null }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = whatsappOrderSchema.safeParse(body);
    if (!parsed.success) {
      await recordRateLimitFailure([ipKey], 15);
      return NextResponse.json({ error: "Invalid order request." }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ orderId: null, stored: false }, { status: 200 });
    }

    // Batched point-read lookup (`db.getAll` join equivalent) instead of scanning full collection.
    const productMap = await getProductsByIds(parsed.data.items.map((item) => item.productId));
    const pricedItems = parsed.data.items
      .map((item) => {
        const product = productMap.get(item.productId);
        if (!product || product.status === "draft") return null;
        return {
          productId: product.id,
          title: product.title,
          quantity: item.quantity,
          size: item.size,
          color: item.color,
          pricePaise: Math.round(product.price * 100),
          lineTotalPaise: Math.round(product.price * item.quantity * 100),
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    if (pricedItems.length === 0) {
      return NextResponse.json({ orderId: null, stored: false }, { status: 200 });
    }

    const subtotalInr = pricedItems.reduce((sum, item) => sum + item.lineTotalPaise / 100, 0);
    const shippingInr = calculateShipping(subtotalInr);
    const totalPaise = Math.round((subtotalInr + shippingInr) * 100);

    const ref = db.collection("orders").doc();
    await ref.set({
      userId: null,
      channel: "whatsapp",
      status: "whatsapp_pending",
      paymentStatus: "manual_whatsapp",
      currency: "INR",
      items: pricedItems,
      subtotalPaise: Math.round(subtotalInr * 100),
      shippingPaise: Math.round(shippingInr * 100),
      amountPaise: totalPaise,
      couponCode: parsed.data.couponCode ? parsed.data.couponCode.toUpperCase() : null,
      shippingAddress: parsed.data.customer ?? null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ orderId: ref.id, stored: true }, { status: 201 });
  } catch (err) {
    console.error("[orders/whatsapp] Failed to log order intent:", err);
    return NextResponse.json({ orderId: null, stored: false }, { status: 200 });
  }
}

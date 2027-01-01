import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getProductsByIds } from "@/lib/server/catalog-store";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import {
  appendCartHistory,
  ensureUserProfile,
  saveCustomerCart,
  type CartHistoryItemSnapshot,
} from "@/lib/server/cart-store";
import { checkRateLimit, getClientIp, hashIdentifier, recordRateLimitFailure } from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import { verifyTurnstileToken } from "@/lib/server/turnstile";
import { calculateShipping } from "@/lib/whatsapp";
import type { ProductColor, ProductSize } from "@/types";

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
      phone: z
        .string()
        .trim()
        .max(20)
        .refine((v) => !v || /^\+?[0-9\s-]{10,18}$/.test(v), "Enter a valid phone number")
        .optional()
        .default(""),
      line1: z.string().trim().max(200).optional().default(""),
      line2: z.string().trim().max(200).optional().default(""),
      city: z.string().trim().max(100).optional().default(""),
      state: z.string().trim().max(100).optional().default(""),
      postalCode: z.string().trim().max(12).optional().default(""),
    })
    .optional(),
  couponCode: z.string().trim().max(40).optional().default(""),
  saveAddress: z.boolean().optional().default(true),
  clearCart: z.boolean().optional().default(true),
  "cf-turnstile-response": z.string().max(2048).optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  // Strictly require a verified Firebase user session for WhatsApp checkout.
  const customerAuth = await verifyCustomerRequest(request, { checkRevoked: false });
  if (!customerAuth) {
    return NextResponse.json(
      { error: "Please sign in to place an order on WhatsApp." },
      { status: 401 },
    );
  }

  const ipKey = `wa:${hashIdentifier(getClientIp(request))}`;
  const userKey = `wa_uid:${hashIdentifier(customerAuth.uid)}`;
  const limit = await checkRateLimit([ipKey, userKey], 20);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many checkout requests. Please wait a moment and try again." },
      { status: 429 },
    );
  }

  try {
    const body = await request.json();
    const parsed = whatsappOrderSchema.safeParse(body);
    if (!parsed.success) {
      await recordRateLimitFailure([ipKey], 20);
      return NextResponse.json({ error: "Invalid order request." }, { status: 400 });
    }

    const botCheck = await verifyTurnstileToken({
      request,
      token: parsed.data["cf-turnstile-response"],
      expectedAction: "checkout",
    });
    if (!botCheck.ok) {
      return NextResponse.json(
        { error: "Please complete the bot check before placing your order." },
        { status: 403 },
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { error: "Order service is temporarily unavailable." },
        { status: 503 },
      );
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

    const nowIso = new Date().toISOString();
    const ref = db.collection("orders").doc();
    await ref.set({
      userId: customerAuth.uid,
      customerEmail: customerAuth.email,
      channel: "whatsapp",
      status: "whatsapp_pending",
      paymentStatus: "manual_whatsapp",
      currency: "INR",
      items: pricedItems,
      subtotalPaise: Math.round(subtotalInr * 100),
      shippingPaise: Math.round(shippingInr * 100),
      amountPaise: totalPaise,
      refundedAmountPaise: 0,
      refunds: [],
      couponCode: parsed.data.couponCode ? parsed.data.couponCode.toUpperCase() : null,
      shippingAddress: parsed.data.customer ?? null,
      tracking: {
        events: [
          {
            status: "whatsapp_pending",
            title: "Order placed via WhatsApp",
            at: nowIso,
          },
        ],
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const address = parsed.data.customer;
    const hasCompleteAddress =
      Boolean(address?.name?.trim()) &&
      Boolean(address?.phone?.trim()) &&
      Boolean(address?.line1?.trim()) &&
      Boolean(address?.city?.trim()) &&
      Boolean(address?.state?.trim()) &&
      /^[1-9][0-9]{5}$/.test(address?.postalCode?.trim() ?? "");

    const historySnapshots: CartHistoryItemSnapshot[] = pricedItems.map((item) => ({
      productId: item.productId,
      title: item.title,
      slug: item.slug,
      image: item.image,
      unitPrice: Math.round(item.pricePaise / 100),
      quantity: item.quantity,
      size: item.size as ProductSize,
      color: item.color as ProductColor,
    }));

    await Promise.all([
      ensureUserProfile(
        customerAuth,
        parsed.data.saveAddress && hasCompleteAddress && address
          ? {
              displayName: address.name.trim(),
              phone: address.phone.trim(),
              defaultAddress: {
                name: address.name.trim(),
                phone: address.phone.trim(),
                line1: address.line1.trim(),
                line2: address.line2.trim(),
                city: address.city.trim(),
                state: address.state.trim(),
                postalCode: address.postalCode.trim(),
              },
            }
          : undefined,
      ),
      appendCartHistory(customerAuth.uid, {
        action: "checkout_initiated",
        items: historySnapshots,
        orderId: ref.id,
        totalInr,
        note: parsed.data.couponCode
          ? `WhatsApp order (code: ${parsed.data.couponCode.toUpperCase()})`
          : "WhatsApp order placed",
      }),
      parsed.data.clearCart ? saveCustomerCart(customerAuth.uid, []) : Promise.resolve([]),
    ]);

    return NextResponse.json(
      {
        orderId: ref.id,
        stored: true,
        subtotalInr,
        shippingInr,
        totalInr,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[orders/whatsapp] Failed to log order intent:", err);
    return NextResponse.json({ error: "Unable to create order right now." }, { status: 500 });
  }
}

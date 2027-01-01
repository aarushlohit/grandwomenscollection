import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { updateOrderTrackingAdmin } from "@/lib/server/order-service";
import { isSafeTrackingUrl } from "@/lib/order-tracking";
import { isSameOrigin, isValidResourceId } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const updateSchema = z.object({
  status: z
    .enum([
      "whatsapp_pending",
      "pending_payment",
      "confirmed",
      "packed",
      "shipped",
      "delivered",
      "cancelled",
      "refunded",
    ])
    .optional(),
  paymentStatus: z
    .enum(["manual_whatsapp", "pending", "paid", "partially_refunded", "refunded", "failed"])
    .optional(),
  courierName: z.string().trim().max(80).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
  trackingUrl: z.string().trim().max(512).optional(),
  estimatedDelivery: z.string().trim().max(80).optional(),
  note: z.string().trim().max(280).optional(),
});

export async function PATCH(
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
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order update payload." }, { status: 400 });
    }
    if (!isSafeTrackingUrl(parsed.data.trackingUrl)) {
      return NextResponse.json(
        { error: "Tracking URL must start with https://" },
        { status: 400 },
      );
    }

    const order = await updateOrderTrackingAdmin({
      orderId: id,
      ...parsed.data,
      actorEmail: session.email,
    });

    await recordAuditEvent({
      request,
      actorEmail: session.email,
      role: session.role,
      action: "admin.order.update",
      resource: `orders/${id}`,
      outcome: "success",
      details: {
        status: order.status,
        paymentStatus: order.paymentStatus,
        trackingNumber: order.tracking.trackingNumber ?? "",
      },
    });

    return NextResponse.json({ order }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unable to update order.";
    if (msg === "Order not found.") {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    console.error("[admin/orders PATCH] Error:", err);
    return NextResponse.json({ error: "Unable to update order." }, { status: 500 });
  }
}

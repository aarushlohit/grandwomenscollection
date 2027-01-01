import { NextResponse } from "next/server";
import { z } from "zod";
import { lookupPublicOrderTracking } from "@/lib/server/order-service";
import {
  checkRateLimit,
  getClientIp,
  hashIdentifier,
  recordRateLimitFailure,
} from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import { verifyTurnstileToken } from "@/lib/server/turnstile";

export const dynamic = "force-dynamic";

const trackSchema = z.object({
  orderRef: z.string().trim().min(4).max(128),
  contact: z.string().trim().min(6).max(160),
  "cf-turnstile-response": z.string().max(2048).optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const ipKey = `track:${hashIdentifier(getClientIp(request))}`;
  const limit = await checkRateLimit([ipKey], 20);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many tracking lookups. Please wait a few minutes." },
      { status: 429 },
    );
  }

  try {
    const body = await request.json();
    const parsed = trackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid Order ID (or Invoice No.) and your email or phone number." },
        { status: 400 },
      );
    }

    const botCheck = await verifyTurnstileToken({
      request,
      token: parsed.data["cf-turnstile-response"],
      expectedAction: "track_order",
    });
    if (!botCheck.ok) {
      return NextResponse.json(
        { error: "Please complete the bot check and try again." },
        { status: 403 },
      );
    }

    const refKey = `track_ref:${hashIdentifier(parsed.data.orderRef)}`;
    const refLimit = await checkRateLimit([refKey], 10);
    if (!refLimit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts for this order reference. Please wait a few minutes." },
        { status: 429 },
      );
    }

    const result = await lookupPublicOrderTracking(parsed.data.orderRef, parsed.data.contact);
    if (!result) {
      await recordRateLimitFailure([ipKey, refKey], 10);
      return NextResponse.json(
        { error: "No matching order found for that reference and contact detail." },
        { status: 404 },
      );
    }

    return NextResponse.json({ order: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[orders/track] Error:", err);
    return NextResponse.json({ error: "Unable to check order status right now." }, { status: 500 });
  }
}

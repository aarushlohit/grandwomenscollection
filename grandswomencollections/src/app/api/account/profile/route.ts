import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import { ensureUserProfile } from "@/lib/server/cart-store";
import { isSameOrigin } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const addressSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{10,18}$/),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/),
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(24).optional().default(""),
  defaultAddress: addressSchema.optional(),
});

export async function GET(request: Request) {
  const customer = await verifyCustomerRequest(request);
  if (!customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const profile = await ensureUserProfile(customer);
    return NextResponse.json(
      { profile },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/account/profile GET] Failed:", err);
    return NextResponse.json({ error: "Unable to load profile." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const customer = await verifyCustomerRequest(request);
  if (!customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter valid profile details." }, { status: 400 });
    }

    const profile = await ensureUserProfile(customer, {
      displayName: parsed.data.displayName,
      phone: parsed.data.phone,
      ...(parsed.data.defaultAddress ? { defaultAddress: parsed.data.defaultAddress } : {}),
    });

    return NextResponse.json(
      { profile },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/account/profile PUT] Failed:", err);
    return NextResponse.json({ error: "Unable to update profile." }, { status: 500 });
  }
}

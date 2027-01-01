import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession, refreshAdminSessionCookie, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { isSafeHref, isSafeImageUrl, isSameOrigin } from "@/lib/server/security";
import { readStorefrontConfig, saveStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

const safeImageSchema = z.string().trim().max(2048).refine(isSafeImageUrl, "Invalid image URL");
const safeHrefSchema = z.string().trim().max(512).refine(isSafeHref, "Only internal paths are allowed");

const cardSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  note: z.string().trim().max(120).default(""),
  copy: z.string().trim().max(300).optional(),
  image: safeImageSchema,
  href: safeHrefSchema,
});

const storefrontSchema = z.object({
  brandStory: z.object({
    eyebrow: z.string().trim().max(80),
    heading: z.string().trim().max(120),
    emphasis: z.string().trim().max(80),
    body: z.string().trim().max(600),
    image: safeImageSchema,
    badgeValue: z.string().trim().max(20),
    badgeLabel: z.string().trim().max(80),
    stats: z
      .array(z.object({ value: z.string().trim().max(24), label: z.string().trim().max(40) }))
      .min(1)
      .max(4),
  }),
  bridalEdit: z.object({
    eyebrow: z.string().trim().max(80),
    heading: z.string().trim().max(140),
    emphasis: z.string().trim().max(80),
    copy: z.string().trim().max(400),
    image: safeImageSchema,
    ctaLabel: z.string().trim().max(60),
    href: safeHrefSchema,
  }),
  houseCollections: z.array(cardSchema).max(6),
  legacyCategories: z.array(cardSchema).max(6),
  craftItems: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        tag: z.string().trim().max(40),
        title: z.string().trim().max(100),
        copy: z.string().trim().max(300),
        image: safeImageSchema,
      }),
    )
    .max(6),
  occasions: z.array(cardSchema).max(8),
  philosophy: z.object({
    eyebrow: z.string().trim().max(80),
    quote: z.string().trim().max(160),
    emphasis: z.string().trim().max(80),
    subtitle: z.string().trim().max(240),
  }),
  collections: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/),
        title: z.string().trim().min(1).max(120),
        season: z.string().trim().max(60).default(""),
        description: z.string().trim().max(400).default(""),
        image: safeImageSchema,
      }),
    )
    .max(20),
  festivalMode: z
    .enum([
      "auto",
      "none",
      "new-year",
      "pongal",
      "republic-day",
      "holi",
      "tamil-puthandu",
      "independence-day",
      "onam",
      "navaratri",
      "diwali",
      "christmas",
    ])
    .optional()
    .default("auto"),
});

export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;
  const storefront = await readStorefrontConfig();
  return NextResponse.json({ storefront }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json();
    const parsed = storefrontSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid storefront configuration.", details: parsed.error.flatten() },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const saved = await saveStorefrontConfig(parsed.data);
    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "storefront.update",
      resource: "/api/admin/storefront",
      outcome: "success",
    });

    const res = NextResponse.json({ storefront: saved }, { headers: { "Cache-Control": "no-store" } });
    if (session) refreshAdminSessionCookie(res, session);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save storefront settings.";
    return NextResponse.json(
      { error: message },
      { status: message.includes("not configured") ? 503 : 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}

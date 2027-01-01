import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyCustomerRequest } from "@/lib/server/customer-auth";
import {
  appendCartHistory,
  enrichCartSnapshots,
  ensureUserProfile,
  mergeCartItems,
  readCustomerCart,
  readCustomerCartHistory,
  readCustomerOrders,
  sanitizeCartItems,
  saveCustomerCart,
  type CartHistoryAction,
  type StoredCartItem,
} from "@/lib/server/cart-store";
import { checkRateLimit, hashIdentifier } from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/security";
import type { ProductColor, ProductSize } from "@/types";

export const dynamic = "force-dynamic";

const cartItemSchema = z.object({
  productId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  quantity: z.number().int().min(1).max(20),
  size: z.string().trim().min(1).max(32),
  color: z.string().trim().min(1).max(40),
});

const cartEventSchema = z.object({
  action: z.enum(["added", "updated", "removed"]),
  productId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  quantity: z.number().int().min(1).max(20),
  size: z.string().trim().min(1).max(32),
  color: z.string().trim().min(1).max(40),
});

const syncBodySchema = z.object({
  mode: z.enum(["merge", "replace", "clear"]),
  items: z.array(cartItemSchema).max(50).optional().default([]),
  event: cartEventSchema.optional(),
  events: z.array(cartEventSchema).max(50).optional().default([]),
});

export async function GET(request: Request) {
  const customer = await verifyCustomerRequest(request);
  if (!customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rateKey = `cart_get:${hashIdentifier(customer.uid)}`;
  const limit = await checkRateLimit([rateKey], 90);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many bag requests. Please wait a moment." },
      { status: 429 },
    );
  }

  const scope = new URL(request.url).searchParams.get("scope") === "bag" ? "bag" : "full";
  try {
    if (scope === "bag") {
      const items = await readCustomerCart(customer.uid);
      return NextResponse.json(
        { items },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    const [items, history, orders, profile] = await Promise.all([
      readCustomerCart(customer.uid),
      readCustomerCartHistory(customer.uid),
      readCustomerOrders(customer.uid),
      ensureUserProfile(customer),
    ]);
    return NextResponse.json(
      { items, history, orders, profile },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/cart GET] Failed:", err);
    return NextResponse.json({ error: "Unable to load your bag." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const customer = await verifyCustomerRequest(request);
  if (!customer) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rateKey = `cart:${hashIdentifier(customer.uid)}`;
  const limit = await checkRateLimit([rateKey], 90);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many bag updates. Please wait a moment." }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = syncBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid bag payload." }, { status: 400 });
    }

    const incomingItems = sanitizeCartItems(parsed.data.items);

    if (parsed.data.mode === "merge") {
      const [previousItems, profile] = await Promise.all([
        readCustomerCart(customer.uid),
        ensureUserProfile(customer),
      ]);
      const merged = mergeCartItems(previousItems, incomingItems);
      // Skip Firestore write when signed-in user had zero guest items or events.
      if (incomingItems.length > 0) {
        await saveCustomerCart(customer.uid, merged.items);
      }

      // Record guest activity items and/or merge snapshot in user's cart history.
      if (parsed.data.events.length > 0) {
        const recentEvents = parsed.data.events.slice(-10);
        const byAction = new Map<CartHistoryAction, StoredCartItem[]>();
        for (const ev of recentEvents) {
          const list = byAction.get(ev.action) ?? [];
          list.push({
            productId: ev.productId,
            quantity: ev.quantity,
            size: ev.size as ProductSize,
            color: ev.color as ProductColor,
          });
          byAction.set(ev.action, list);
        }
        for (const [action, actionItems] of byAction.entries()) {
          const snapshots = await enrichCartSnapshots(actionItems);
          await appendCartHistory(customer.uid, {
            action,
            items: snapshots,
            note: "Saved from before sign-in",
          });
        }
      }

      if (incomingItems.length > 0 && merged.previousCount > 0) {
        const mergedSnapshots = await enrichCartSnapshots(merged.items);
        await appendCartHistory(customer.uid, {
          action: "merged",
          items: mergedSnapshots,
          note: `Restored ${merged.previousCount} saved item${merged.previousCount === 1 ? "" : "s"} and appended ${incomingItems.length} new item${incomingItems.length === 1 ? "" : "s"}`,
        });
      } else if (incomingItems.length > 0 && parsed.data.events.length === 0) {
        const addedSnapshots = await enrichCartSnapshots(incomingItems);
        await appendCartHistory(customer.uid, {
          action: "added",
          items: addedSnapshots,
          note: "Saved from before sign-in",
        });
      }

      const [history, orders] = await Promise.all([
        readCustomerCartHistory(customer.uid),
        readCustomerOrders(customer.uid),
      ]);

      return NextResponse.json(
        {
          items: merged.items,
          previousCount: merged.previousCount,
          appendedCount: merged.appendedCount,
          history,
          orders,
          profile,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    if (parsed.data.mode === "clear") {
      const previousItems = await readCustomerCart(customer.uid);
      if (previousItems.length > 0) {
        await saveCustomerCart(customer.uid, []);
        const snapshots = await enrichCartSnapshots(previousItems);
        const appendedHistory = await appendCartHistory(customer.uid, {
          action: "cleared",
          items: snapshots,
          note: "Bag cleared",
        });
        return NextResponse.json(
          { items: [], ...(appendedHistory ? { appendedHistory } : {}) },
          { headers: { "Cache-Control": "no-store, max-age=0" } },
        );
      }
      return NextResponse.json(
        { items: [] },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    // mode === "replace" — return newly created history entry instead of re-reading 40 docs.
    const saved = await saveCustomerCart(customer.uid, incomingItems);
    let appendedHistory = null;
    if (parsed.data.event) {
      const ev = parsed.data.event;
      const snapshot = await enrichCartSnapshots([
        {
          productId: ev.productId,
          quantity: ev.quantity,
          size: ev.size as ProductSize,
          color: ev.color as ProductColor,
        },
      ]);
      appendedHistory = await appendCartHistory(customer.uid, {
        action: ev.action,
        items: snapshot,
      });
    }
    return NextResponse.json(
      { items: saved, ...(appendedHistory ? { appendedHistory } : {}) },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/cart POST] Failed:", err);
    return NextResponse.json({ error: "Unable to save your bag." }, { status: 500 });
  }
}

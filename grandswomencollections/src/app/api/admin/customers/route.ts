import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { getAdminDb } from "@/lib/server/firebase-admin";

export const dynamic = "force-dynamic";

function toIso(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return "";
}

export interface CrmCustomerRecord {
  id: string;
  displayName: string;
  email: string;
  phone: string;
  cityState: string;
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  lifetimeSpendPaise: number;
  refundedPaise: number;
  activeCartItems: number;
  lastOrderAt: string;
  createdAt: string;
  tags: string[];
  notes: string;
  followUpAt: string;
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
  }

  try {
    const [usersSnap, ordersSnap, cartsSnap, notesSnap] = await Promise.all([
      db.collection("users").limit(200).get(),
      db.collection("orders").orderBy("createdAt", "desc").limit(200).get(),
      db.collection("carts").limit(200).get(),
      db.collection("customerNotes").limit(200).get(),
    ]);

    const map = new Map<string, CrmCustomerRecord>();

    const ensure = (id: string): CrmCustomerRecord => {
      let existing = map.get(id);
      if (!existing) {
        existing = {
          id,
          displayName: "",
          email: "",
          phone: "",
          cityState: "",
          totalOrders: 0,
          paidOrders: 0,
          pendingOrders: 0,
          lifetimeSpendPaise: 0,
          refundedPaise: 0,
          activeCartItems: 0,
          lastOrderAt: "",
          createdAt: "",
          tags: [],
          notes: "",
          followUpAt: "",
        };
        map.set(id, existing);
      }
      return existing;
    };

    for (const doc of usersSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      const addr = (d.defaultAddress && typeof d.defaultAddress === "object"
        ? d.defaultAddress
        : {}) as Record<string, unknown>;
      const c = ensure(doc.id);
      c.displayName = typeof d.displayName === "string" ? d.displayName : "";
      c.email = typeof d.email === "string" ? d.email : "";
      c.phone =
        typeof d.phone === "string" && d.phone
          ? d.phone
          : typeof addr.phone === "string"
            ? addr.phone
            : "";
      c.cityState = [addr.city, addr.state].filter((v) => typeof v === "string" && v).join(", ");
      c.createdAt = toIso(d.createdAt);
    }

    for (const doc of ordersSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      const uid = typeof d.userId === "string" && d.userId ? d.userId : "";
      if (!uid) continue;
      const addr = (d.shippingAddress && typeof d.shippingAddress === "object"
        ? d.shippingAddress
        : {}) as Record<string, unknown>;
      const c = ensure(uid);
      c.totalOrders += 1;
      const paymentStatus = typeof d.paymentStatus === "string" ? d.paymentStatus : "";
      const status = typeof d.status === "string" ? d.status : "";
      const amountPaise = typeof d.amountPaise === "number" ? d.amountPaise : 0;
      const refunded = typeof d.refundedAmountPaise === "number" ? d.refundedAmountPaise : 0;
      c.refundedPaise += refunded;
      if (paymentStatus === "paid" || paymentStatus === "partially_refunded") {
        c.paidOrders += 1;
        c.lifetimeSpendPaise += Math.max(0, amountPaise - refunded);
      } else if (status === "whatsapp_pending" || status === "pending_payment") {
        c.pendingOrders += 1;
      }
      if (!c.displayName && typeof addr.name === "string") c.displayName = addr.name;
      if (!c.phone && typeof addr.phone === "string") c.phone = addr.phone;
      if (!c.email && typeof d.customerEmail === "string") c.email = d.customerEmail;
      if (!c.cityState) {
        c.cityState = [addr.city, addr.state].filter((v) => typeof v === "string" && v).join(", ");
      }
      const orderAt = toIso(d.createdAt);
      if (orderAt && (!c.lastOrderAt || orderAt > c.lastOrderAt)) {
        c.lastOrderAt = orderAt;
      }
    }

    for (const doc of cartsSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      const items = Array.isArray(d.items) ? d.items : [];
      if (items.length === 0) continue;
      const c = ensure(doc.id);
      c.activeCartItems = items.reduce(
        (sum, entry) =>
          sum + (entry && typeof (entry as { quantity?: number }).quantity === "number" ? (entry as { quantity: number }).quantity : 1),
        0,
      );
    }

    // Private admin-only CRM notes stored in `customerNotes/{uid}` (never readable by customers).
    for (const doc of notesSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      const c = map.get(doc.id);
      if (!c) continue;
      c.tags = Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === "string") : [];
      c.notes = typeof d.notes === "string" ? d.notes : "";
      c.followUpAt = typeof d.followUpAt === "string" ? d.followUpAt : "";
    }

    const customers = Array.from(map.values()).sort((a, b) => {
      if (b.lifetimeSpendPaise !== a.lifetimeSpendPaise) return b.lifetimeSpendPaise - a.lifetimeSpendPaise;
      if (b.totalOrders !== a.totalOrders) return b.totalOrders - a.totalOrders;
      return (b.lastOrderAt || b.createdAt).localeCompare(a.lastOrderAt || a.createdAt);
    });

    return NextResponse.json({ customers }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[admin/customers GET] Failed:", err);
    return NextResponse.json({ error: "Unable to load customers." }, { status: 500 });
  }
}

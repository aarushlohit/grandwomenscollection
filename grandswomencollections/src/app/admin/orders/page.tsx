"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { backend } from "@/lib/firebase/backend";
import { getClientFirestore } from "@/lib/firebase/client";
import { formatCurrency } from "@/lib/utils";

interface AdminOrder {
  id: string;
  userId?: string;
  status: string;
  refundStatus?: string;
  amountPaise: number;
  shippingAddress?: { name?: string; city?: string; phone?: string };
}

const nextStatusMap: Record<string, "processing" | "shipped" | "delivered" | null> = {
  paid: "processing",
  processing: "shipped",
  shipped: "delivered",
  delivered: null,
};

export default function AdminOrdersPage() {
  const { user, configured } = useAuth();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [carrier, setCarrier] = useState("BlueDart");
  const [trackingNumber, setTrackingNumber] = useState("");

  async function loadOrders() {
    if (!configured || !user) return;
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(getClientFirestore(), "orders"), orderBy("createdAt", "desc"), limit(50)));
      setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminOrder, "id">) })));
    } catch {
      setMessage("Unable to load orders. Operations/admin role is required.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, configured]);

  async function advanceOrder(order: AdminOrder) {
    const nextStatus = nextStatusMap[order.status];
    if (!nextStatus) return;
    setMessage("");
    try {
      await backend.adminUpdateOrderStatus({
        orderId: order.id,
        status: nextStatus,
        ...(nextStatus === "shipped" ? { carrier, trackingNumber } : {}),
      });
      setMessage(`Order ${order.id} updated to ${nextStatus}.`);
      await loadOrders();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to update order status.");
    }
  }

  async function refundOrder(orderId: string) {
    setMessage("");
    try {
      await backend.adminRefundOrder({ orderId });
      setMessage(`Refund requested for order ${orderId}.`);
      await loadOrders();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to initiate refund.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-5xl">Orders</h1>
        <p className="mt-2 text-xs text-white/50">Order pipeline with payment state, fulfillment state, and Razorpay refunds.</p>
        {message && <p className="mt-3 text-xs text-amber-300">{message}</p>}
      </div>

      {!configured || !user ? (
        <Card className="p-8 text-black">
          {configured
            ? "Sign in with an operations/admin account to manage live orders."
            : "Firebase is not configured in .env.local yet. Order pipeline connects to Firestore orders and Cloud Functions."}
        </Card>
      ) : loading ? (
        <Card className="p-8 text-black">Loading orders…</Card>
      ) : orders.length === 0 ? (
        <Card className="p-8 text-black">No orders found in Firestore yet.</Card>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center gap-3 p-4 text-black">
            <span className="text-xs font-semibold uppercase tracking-wider">Shipping Details (for Ship action):</span>
            <input value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Carrier" className="rounded-lg border border-black/15 px-3 py-1.5 text-sm" />
            <input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="Tracking number" className="rounded-lg border border-black/15 px-3 py-1.5 text-sm" />
          </Card>

          {orders.map((order) => {
            const nextStatus = nextStatusMap[order.status];
            return (
              <Card key={order.id} className="flex flex-wrap items-center justify-between gap-4 p-6 text-black">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-black/50">#{order.id}</p>
                  <p className="mt-1 font-serif text-2xl">{formatCurrency(Math.round((order.amountPaise ?? 0) / 100))}</p>
                  <p className="mt-1 text-xs text-black/70">
                    Status: <span className="font-semibold capitalize">{order.status}</span>
                    {order.refundStatus ? ` · Refund: ${order.refundStatus}` : ""}
                    {order.shippingAddress?.name ? ` · ${order.shippingAddress.name} (${order.shippingAddress.city})` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {nextStatus && (
                    <button
                      onClick={() => void advanceOrder(order)}
                      className="rounded-full bg-[#171310] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#b98a3d]"
                    >
                      Mark {nextStatus}
                    </button>
                  )}
                  {!order.refundStatus && ["paid", "processing", "shipped", "delivered"].includes(order.status) && (
                    <button
                      onClick={() => void refundOrder(order.id)}
                      className="rounded-full border border-red-600/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-red-700 hover:bg-red-50"
                    >
                      Refund
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

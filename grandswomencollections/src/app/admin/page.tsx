"use client";

import { useEffect, useState } from "react";
import { MetricCard } from "@/components/site/metric-card";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { backend } from "@/lib/firebase/backend";
import { getDashboardMetrics } from "@/lib/site";

interface OperationsDashboard {
  products: number;
  orders: number;
  customers: number;
  estimatedCostUsd: number;
  estimateNotice: string;
}

export default function AdminDashboardPage() {
  const { user, configured } = useAuth();
  const fallback = getDashboardMetrics();
  const [live, setLive] = useState<OperationsDashboard | null>(null);
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    if (!configured || !user) {
      setNotice(
        configured
          ? "Sign in with an admin/operations account to view live Firestore & Cloud Functions metrics."
          : "Firebase is not configured in .env.local yet. Showing preview metrics.",
      );
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await backend.getOperationsDashboard();
        if (!cancelled) {
          setLive(res.data as OperationsDashboard);
          setNotice("");
        }
      } catch {
        if (!cancelled) setNotice("Live metrics require admin/operations role claims. Showing preview metrics.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, configured]);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-white/45">Dashboard</p>
        <h1 className="mt-3 font-serif text-5xl">Commercial overview</h1>
        {notice && <p className="mt-3 text-xs text-amber-300/80">{notice}</p>}
      </div>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Products"
          value={live ? String(live.products) : String(fallback.revenue ? 8 : 0)}
          hint={live ? "Active catalog documents in Firestore." : "Preview catalog count."}
        />
        <MetricCard
          label="Orders"
          value={String(live ? live.orders : fallback.orders)}
          hint="Orders across storefront and assisted sales."
        />
        <MetricCard
          label="Customers"
          value={live ? String(live.customers) : "—"}
          hint="Registered customer profiles."
        />
        <MetricCard
          label={live ? "Est. 30d Cloud Cost" : "Conversion"}
          value={live ? `$${live.estimatedCostUsd}` : `${fallback.conversionRate}%`}
          hint={live ? live.estimateNotice : "Product page to order conversion."}
        />
      </div>
      <Card className="p-6 text-black">
        Product, coupon, content, and AI controls are separated into dedicated admin routes so the customer storefront stays clean.
      </Card>
    </div>
  );
}

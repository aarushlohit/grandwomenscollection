"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { backend } from "@/lib/firebase/backend";
import { securityEvents as fallbackEvents } from "@/lib/data/catalog";

interface SocEvent {
  id: string;
  type?: string;
  severity?: string;
  source?: string;
  sourceIp?: string;
  route?: string;
  details?: unknown;
  createdAt?: string;
}

interface SocDashboardData {
  summary: {
    securityEvents24h: number;
    failedLogins24h: number;
    honeypotEvents24h: number;
    cloudflareBlocks24h: number;
  };
  events: SocEvent[];
  health: { status?: string; responseTimeMs?: number };
  backup: { status?: string };
}

export default function AdminSocPage() {
  const { user, configured } = useAuth();
  const [data, setData] = useState<SocDashboardData | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!configured || !user) {
      setNotice(
        configured
          ? "Sign in with an operations/SOC admin account to view live security telemetry."
          : "Firebase is not configured in .env.local yet. Showing sample SOC events.",
      );
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await backend.getSocDashboard();
        if (!cancelled) {
          setData(res.data as SocDashboardData);
          setNotice("");
        }
      } catch {
        if (!cancelled) setNotice("Live SOC feed requires operations/SOC admin role. Showing sample events.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, configured]);

  const events: SocEvent[] = data ? data.events : fallbackEvents;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-5xl">SOC Dashboard</h1>
        {notice && <p className="mt-2 text-xs text-amber-300/80">{notice}</p>}
      </div>

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5 text-black"><p className="text-xs uppercase tracking-wider opacity-60">Events (24h)</p><p className="mt-2 font-serif text-3xl">{data.summary.securityEvents24h}</p></Card>
          <Card className="p-5 text-black"><p className="text-xs uppercase tracking-wider opacity-60">Failed Logins</p><p className="mt-2 font-serif text-3xl">{data.summary.failedLogins24h}</p></Card>
          <Card className="p-5 text-black"><p className="text-xs uppercase tracking-wider opacity-60">Honeypot Hits</p><p className="mt-2 font-serif text-3xl">{data.summary.honeypotEvents24h}</p></Card>
          <Card className="p-5 text-black"><p className="text-xs uppercase tracking-wider opacity-60">System Health</p><p className="mt-2 font-serif text-3xl capitalize">{data.health?.status ?? "unknown"}</p></Card>
        </div>
      )}

      <div className="grid gap-4">
        {events.map((event) => (
          <Card key={event.id} className="p-6 text-black">
            <p className="text-sm font-medium">{event.type ?? "event"} {event.severity ? `· ${event.severity}` : ""}</p>
            <p className="mt-2 text-sm">{typeof event.details === "string" ? event.details : JSON.stringify(event.details ?? {})}</p>
            <p className="mt-3 text-xs text-black/60">{event.sourceIp ?? "unknown"} {event.route ? `· ${event.route}` : ""}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";

interface SecurityEventItem {
  id: string;
  type: string;
  severity: string;
  source: string;
  sourceIp: string;
  route: string;
  action: string;
  userAgent: string;
  createdAt: string;
}

interface AuditItem {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  resource: string;
  outcome: string;
  ip: string;
}

interface SecuritySummary {
  total: number;
  honeypot: number;
  decoyLogins: number;
  canaryProbes: number;
}

export function SecurityAlertsPanel() {
  const [events, setEvents] = useState<SecurityEventItem[]>([]);
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [summary, setSummary] = useState<SecuritySummary>({
    total: 0,
    honeypot: 0,
    decoyLogins: 0,
    canaryProbes: 0,
  });
  const [loading, setLoading] = useState(true);

  async function loadAlerts() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/security", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        events?: SecurityEventItem[];
        audits?: AuditItem[];
        summary?: SecuritySummary;
      };
      setEvents(data.events ?? []);
      setAudits(data.audits ?? []);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAlerts();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-normal sm:text-4xl">Security &amp; Honeypot Alerts</h1>
          <p className="mt-1 text-sm text-[#6b6259]">
            Live notifications from decoy admin portal logins, canary secret probes, and real admin audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAlerts()}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1f1a15]/15 bg-white px-4 text-xs font-medium hover:bg-[#f4efe6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total Alerts" value={summary.total} tone="neutral" />
        <StatCard label="Honeypot Triggers" value={summary.honeypot} tone="danger" />
        <StatCard label="Decoy Admin Logins" value={summary.decoyLogins} tone="warn" />
        <StatCard label="Canary API Probes" value={summary.canaryProbes} tone="danger" />
      </div>

      <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-5">
        <h2 className="flex items-center gap-2 font-medium text-[#1f1a15]">
          <ShieldAlert className="h-4 w-4 text-red-600" /> Honeypot &amp; Threat Feed
        </h2>
        {events.length === 0 ? (
          <p className="mt-4 text-sm text-[#6b6259]">No honeypot triggers or decoy login attempts recorded yet.</p>
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {events.map((event) => (
                <div key={event.id} className="rounded-xl border border-[#1f1a15]/10 bg-[#faf8f4] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        event.severity === "critical"
                          ? "bg-red-100 text-red-800"
                          : event.severity === "high"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {event.severity}
                    </span>
                    <span className="text-[11px] text-[#6b6259]">
                      {event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}
                    </span>
                  </div>
                  <p className="mt-2 font-medium text-[#1f1a15]">{event.action || event.type}</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-[#4a423a]">{event.route || "—"}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#6b6259]">IP: {event.sourceIp}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1f1a15]/10 text-[10px] uppercase tracking-wider text-[#6b6259]">
                  <tr>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Severity</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Route</th>
                    <th className="py-2 pr-4">IP</th>
                    <th className="py-2">User-Agent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1a15]/5">
                  {events.map((event) => (
                    <tr key={event.id}>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-[#6b6259]">
                        {event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            event.severity === "critical"
                              ? "bg-red-100 text-red-800"
                              : event.severity === "high"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {event.severity}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-[#1f1a15]">{event.action || event.type}</td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-[#4a423a]">{event.route || "—"}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-[#1f1a15]">{event.sourceIp}</td>
                      <td className="max-w-[240px] truncate py-2.5 text-[#6b6259]">{event.userAgent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-5">
        <h2 className="font-medium text-[#1f1a15]">Real Admin Audit Trail</h2>
        {audits.length === 0 ? (
          <p className="mt-4 text-sm text-[#6b6259]">No admin audit entries recorded yet.</p>
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {audits.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#1f1a15]/10 bg-[#faf8f4] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-[#1f1a15]">{a.action}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium capitalize text-[#4a423a]">
                      {a.outcome}
                    </span>
                  </div>
                  <p className="mt-1.5 break-all text-[#4a423a]">{a.actorEmail}</p>
                  <p className="mt-1 text-[11px] text-[#6b6259]">
                    {a.timestamp ? new Date(a.timestamp).toLocaleString() : "—"} · {a.ip}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1f1a15]/10 text-[10px] uppercase tracking-wider text-[#6b6259]">
                  <tr>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Outcome</th>
                    <th className="py-2">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1a15]/5">
                  {audits.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap py-2 pr-4 text-[#6b6259]">
                        {a.timestamp ? new Date(a.timestamp).toLocaleString() : "—"}
                      </td>
                      <td className="py-2 pr-4 text-[#1f1a15]">{a.actorEmail}</td>
                      <td className="py-2 pr-4 font-mono text-[11px]">{a.action}</td>
                      <td className="py-2 pr-4 capitalize">{a.outcome}</td>
                      <td className="py-2 font-mono text-[11px] text-[#6b6259]">{a.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: "neutral" | "warn" | "danger" }) {
  const color =
    tone === "danger"
      ? "text-red-700"
      : tone === "warn"
        ? "text-amber-700"
        : "text-[#1f1a15]";
  return (
    <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-[#6b6259]">{label}</p>
      <p className={`mt-2 font-serif text-4xl font-normal lining-nums tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

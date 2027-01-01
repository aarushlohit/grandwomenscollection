"use client";

import { useState, type FormEvent } from "react";
import { Activity, Database, KeyRound, Lock, Server, Shield, Users } from "lucide-react";

const PORTAL_OPERATOR = "ops-backup@gwc-internal.example";
const PORTAL_ACCESS_KEY = "GwcOps#2025!Backup";

async function recordPortalEvent(action: string, email?: string) {
  try {
    await fetch("/api/auth/honeypot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        route: "/admin-login",
        ...(email ? { email } : {}),
      }),
    });
  } catch {
    // Non-blocking audit reporting.
  }
}

export default function LegacyOperationsLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [entered, setEntered] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    await recordPortalEvent("operator-login-attempt", email.trim());
    if (email.trim().toLowerCase() === PORTAL_OPERATOR && password === PORTAL_ACCESS_KEY) {
      setEntered(true);
      return;
    }
    await new Promise((r) => setTimeout(r, 450));
    setError("Invalid operator credentials. Repeated attempts are logged.");
  }

  async function handlePortalAction(action: string, message: string) {
    await recordPortalEvent(action);
    setNotice(message);
  }

  if (entered) {
    return (
      <main className="min-h-screen bg-[#0f1115] text-[#e6e8ec]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-400">
                Operations Console · v2.1
              </p>
              <h1 className="mt-1 font-serif text-3xl text-white">GWC Internal Control Panel</h1>
            </div>
            <div className="flex items-center gap-3 text-xs text-white/60">
              <span>{PORTAL_OPERATOR}</span>
              <button
                type="button"
                onClick={() => setEntered(false)}
                className="min-h-9 rounded-md border border-white/15 px-3 py-1.5 hover:bg-white/10"
              >
                Sign out
              </button>
            </div>
          </div>

          {notice && (
            <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              {notice}
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: "Pending Orders", value: "48", icon: Activity },
              { label: "Customer Records", value: "12,419", icon: Users },
              { label: "Primary Region", value: "ap-south-1", icon: Server },
              { label: "Replication", value: "Healthy", icon: Database },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex items-center justify-between text-xs text-white/50">
                  <span>{item.label}</span>
                  <item.icon className="h-4 w-4 text-amber-400" />
                </div>
                <p className="mt-3 text-xl font-semibold text-white sm:text-2xl">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="h-4 w-4 text-amber-400" /> Service Configuration
              </h2>
              <div className="mt-4 space-y-3 font-mono text-xs">
                <div className="rounded-lg border border-white/10 bg-black/40 p-3">
                  <p className="text-white/40">READ_REPLICA_HOST</p>
                  <p className="mt-1 break-all text-emerald-300">mysql-ro.gwc-internal.local:3306</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/40 p-3">
                  <p className="text-white/40">BACKUP_EXPORT_TOKEN</p>
                  <p className="mt-1 break-all text-emerald-300">
                    {revealed ? "gwc_ops_ro_7e9b2f104c6a8d3e" : "••••••••••••••••••••••••••••••••"}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(true);
                    void handlePortalAction("secret-reveal", "Access event logged for verification.");
                  }}
                  className="min-h-10 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400"
                >
                  Reveal Token
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handlePortalAction(
                      "export-customers",
                      "Export job #90421 queued. Please wait for approval.",
                    )
                  }
                  className="min-h-10 rounded-lg border border-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
                >
                  Export Customers CSV
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Shield className="h-4 w-4 text-amber-400" /> Maintenance Controls
              </h2>
              <p className="mt-2 text-xs leading-5 text-white/55">
                Nightly snapshots are replicated to cold storage. Direct write access requires dual-key approval.
              </p>
              <button
                type="button"
                onClick={() =>
                  void handlePortalAction(
                    "db-snapshot-request",
                    "Snapshot verification pending approval.",
                  )
                }
                className="mt-5 min-h-10 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20"
              >
                Request Database Snapshot
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-5 font-serif text-3xl font-light text-white">Internal Operations Portal</h1>
        <p className="mt-1 text-xs text-white/55">
          Authorized store operators only. All sign-in activity is audited.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-[11px] uppercase tracking-wider text-white/55">Operator Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@grandwomenscollections.com"
              className="mt-1.5 h-11 w-full rounded-lg border border-white/15 bg-black/40 px-3 text-base text-white outline-none focus:border-amber-400 sm:text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] uppercase tracking-wider text-white/55">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter operator password"
              className="mt-1.5 h-11 w-full rounded-lg border border-white/15 bg-black/40 px-3 text-base text-white outline-none focus:border-amber-400 sm:text-sm"
            />
          </label>
          {error && <p className="text-xs text-red-300">{error}</p>}
          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-amber-500 text-xs font-semibold uppercase tracking-[0.16em] text-black transition hover:bg-amber-400"
          >
            Sign In
          </button>
        </form>
        <p className="mt-6 text-center text-[10px] tracking-wide text-white/35">
          GWC Operations · v2.1 · Internal Access
        </p>
      </div>
    </main>
  );
}

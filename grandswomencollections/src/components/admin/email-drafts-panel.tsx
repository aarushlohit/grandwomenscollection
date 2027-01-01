"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";

interface EmailDraftItem {
  id: string;
  orderId: string;
  invoiceNumber?: string;
  kind: "invoice" | "tracking" | "refund";
  to: string;
  subject: string;
  bodyText: string;
  status: "draft" | "sent" | "dismissed";
  failureReason: string;
  providerTried: string;
  attempts: number;
  createdAt: string;
  sentAt?: string;
}

export function EmailDraftsPanel() {
  const [drafts, setDrafts] = useState<EmailDraftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function loadDrafts() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/emails", { cache: "no-store" });
      const data = (await res.json()) as { drafts?: EmailDraftItem[]; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not load email drafts.");
        return;
      }
      setDrafts(Array.isArray(data.drafts) ? data.drafts : []);
    } catch {
      setError("Network error while loading email drafts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDrafts();
  }, []);

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // Ignore clipboard failures on insecure contexts.
    }
  }

  async function updateStatus(id: string, status: "sent" | "dismissed") {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/admin/emails/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setError("Could not update draft status.");
        return;
      }
      setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, status } : d)));
      setFeedback(status === "sent" ? "Marked as manually sent." : "Draft dismissed.");
    } catch {
      setError("Network error while updating draft.");
    } finally {
      setBusyId(null);
    }
  }

  async function retrySend(draft: EmailDraftItem) {
    setBusyId(draft.id);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/emails/${encodeURIComponent(draft.id)}/retry`, {
        method: "POST",
      });
      const data = (await res.json()) as { sent?: boolean; provider?: string; error?: string };
      if (!res.ok || !data.sent) {
        setError(data.error || "Auto-send still unavailable — download the PDF and send from your email app.");
        void loadDrafts();
        return;
      }
      setDrafts((prev) => prev.map((d) => (d.id === draft.id ? { ...d, status: "sent" } : d)));
      setFeedback(`Sent automatically via ${data.provider || "email provider"}.`);
    } catch {
      setError("Network error retrying send.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingCount = drafts.filter((d) => d.status === "draft").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-light text-[#1f1a15] sm:text-4xl">
            Manual Email Drafts
          </h1>
          <p className="mt-1 text-sm text-[#6b6054]">
            Whenever Resend or Cloudflare hits its quota or fails to send, the invoice PDF and message draft appear here so you can send them in one click.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDrafts()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1f1a15]/15 bg-white px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#1f1a15] hover:border-[#9a7230]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-[#e6dfd1] bg-white p-4 text-xs leading-5 text-[#5b5248] sm:p-5">
        <strong className="text-[#1f1a15]">How fallback works:</strong> Auto-emails try{" "}
        <strong>Resend</strong> first → <strong>Cloudflare Email Sending</strong> second → if both fail or hit daily quota, a ready-to-send draft is saved here ({pendingCount} pending). Download the PDF receipt, tap <strong>Open Email App</strong>, attach the PDF, hit Send, and click <strong>Mark Sent</strong>.
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#e6dfd1] bg-white py-14 text-sm text-[#6b6054]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading drafts…
        </div>
      ) : drafts.length === 0 ? (
        <div className="rounded-2xl border border-[#e6dfd1] bg-white p-10 text-center">
          <Mail className="mx-auto h-8 w-8 text-[#9a7230]" />
          <p className="mt-3 text-sm font-medium text-[#1f1a15]">No pending manual emails.</p>
          <p className="mt-1 text-xs text-[#6b6054]">
            All automated emails went through cleanly, or no order emails have been triggered yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {drafts.map((draft) => {
            const mailtoHref = `mailto:${encodeURIComponent(draft.to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.bodyText)}`;
            const isBusy = busyId === draft.id;
            return (
              <div
                key={draft.id}
                className="space-y-3 rounded-2xl border border-[#e6dfd1] bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#f3ece0] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6d5326]">
                        {draft.kind}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                          draft.status === "sent"
                            ? "bg-emerald-50 text-emerald-800"
                            : draft.status === "dismissed"
                              ? "bg-stone-100 text-stone-600"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {draft.status}
                      </span>
                      <span className="text-xs text-[#6b6054]">
                        {draft.invoiceNumber || draft.orderId}
                      </span>
                    </div>
                    <p className="mt-2 break-all text-sm font-semibold text-[#1f1a15]">
                      To: {draft.to}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4f463c]">{draft.subject}</p>
                    {draft.failureReason && draft.status === "draft" && (
                      <p className="mt-1.5 text-[11px] text-rose-700">
                        Auto-send failed ({draft.attempts} try): {draft.failureReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/orders/${encodeURIComponent(draft.orderId)}/invoice`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e6dfd1] px-3 text-xs font-semibold text-[#1f1a15] hover:border-[#9a7230]"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF Receipt
                    </a>
                    <a
                      href={mailtoHref}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#241b16] px-3 text-xs font-semibold text-[#f7f4ed] hover:bg-[#9a7230]"
                    >
                      <Mail className="h-3.5 w-3.5" /> Open Email App
                    </a>
                  </div>
                </div>

                <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#eee7da] bg-[#faf7f1] p-3 font-sans text-xs leading-5 text-[#4f463c]">
                  {draft.bodyText}
                </pre>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyValue(`${draft.id}-to`, draft.to)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e6dfd1] px-3 text-xs text-[#4f463c] hover:border-[#9a7230]"
                  >
                    {copiedKey === `${draft.id}-to` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyValue(`${draft.id}-body`, draft.bodyText)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e6dfd1] px-3 text-xs text-[#4f463c] hover:border-[#9a7230]"
                  >
                    {copiedKey === `${draft.id}-body` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Message
                  </button>
                  {draft.status === "draft" && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void retrySend(draft)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#9a7230]/40 bg-[#faf4e8] px-3 text-xs font-semibold text-[#7a5820] hover:bg-[#f2e4c7] disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" /> Retry Auto-Send
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void updateStatus(draft.id, "sent")}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Sent
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void updateStatus(draft.id, "dismissed")}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e6dfd1] px-3 text-xs text-[#6b6054] hover:border-rose-300 hover:text-rose-700 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

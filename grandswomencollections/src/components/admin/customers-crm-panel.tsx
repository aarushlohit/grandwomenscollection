"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface CrmCustomer {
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

const PRESET_TAGS = ["VIP", "Bridal", "Repeat", "Follow-up", "Issue"] as const;

type SegmentFilter = "all" | "vip" | "repeat" | "cart" | "followup" | "pending";

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function CustomersCrmPanel() {
  const [customers, setCustomers] = useState<CrmCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState<SegmentFilter>("all");

  // Edit drawer/modal state
  const [selected, setSelected] = useState<CrmCustomer | null>(null);
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState("");
  const [editFollowUp, setEditFollowUp] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadCustomers() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/customers", { cache: "no-store" });
      const data = (await res.json()) as { customers?: CrmCustomer[]; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not load customers.");
        return;
      }
      setCustomers(Array.isArray(data.customers) ? data.customers : []);
    } catch {
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCustomers();
  }, []);

  function openCustomer(c: CrmCustomer) {
    setSelected(c);
    setEditTags(c.tags);
    setEditNotes(c.notes);
    setEditFollowUp(c.followUpAt);
    setError("");
  }

  function toggleTag(tag: string) {
    setEditTags((curr) =>
      curr.includes(tag) ? curr.filter((t) => t !== tag) : [...curr, tag],
    );
  }

  async function saveCrm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/customers/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tags: editTags,
          notes: editNotes.trim(),
          followUpAt: editFollowUp.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save customer notes.");
        return;
      }
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === selected.id
            ? { ...c, tags: editTags, notes: editNotes.trim(), followUpAt: editFollowUp.trim() }
            : c,
        ),
      );
      setFeedback(`Saved private CRM notes for ${selected.displayName || selected.email || selected.id}.`);
      setSelected(null);
    } catch {
      setError("Network error saving notes.");
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (segment === "vip" && !c.tags.includes("VIP") && c.lifetimeSpendPaise < 2500000) return false;
      if (segment === "repeat" && c.paidOrders < 2 && c.totalOrders < 2) return false;
      if (segment === "cart" && c.activeCartItems === 0) return false;
      if (segment === "followup" && !c.tags.includes("Follow-up") && !c.followUpAt) return false;
      if (segment === "pending" && c.pendingOrders === 0) return false;
      if (!q) return true;
      return [c.displayName, c.email, c.phone, c.cityState, c.notes, c.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [customers, query, segment]);

  const stats = useMemo(() => {
    const totalRevenue = customers.reduce((s, c) => s + c.lifetimeSpendPaise, 0);
    const repeat = customers.filter((c) => c.totalOrders >= 2).length;
    const activeCarts = customers.filter((c) => c.activeCartItems > 0).length;
    const followUps = customers.filter((c) => c.tags.includes("Follow-up") || Boolean(c.followUpAt)).length;
    return { total: customers.length, totalRevenue, repeat, activeCarts, followUps };
  }, [customers]);

  function whatsAppHref(c: CrmCustomer): string {
    const digits = c.phone.replace(/\D/g, "");
    const target = digits.length === 10 ? `91${digits}` : digits;
    const msg = `Hello ${c.displayName || "there"}! Greetings from Grand Women's Collections (gwcdesigns.in). Let us know if we can assist with your selection.`;
    return `https://wa.me/${target}?text=${encodeURIComponent(msg)}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-light text-[#1f1a15] sm:text-4xl">
            Customers (Mini CRM)
          </h1>
          <p className="mt-1 text-sm text-[#6b6054]">
            Manage buyer relationships, abandoned bags, follow-ups, and private notes (strictly hidden from customers).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCustomers()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1f1a15]/15 bg-white px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#1f1a15] hover:border-[#9a7230]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { label: "Total Customers", value: String(stats.total) },
          { label: "Net Paid Revenue", value: formatCurrency(Math.round(stats.totalRevenue / 100)) },
          { label: "Active Carts", value: String(stats.activeCarts) },
          { label: "Follow-ups", value: String(stats.followUps) },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[#e6dfd1] bg-white p-4 sm:p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9a7230]">
              {card.label}
            </p>
            <p className="mt-2 font-serif text-2xl font-light lining-nums tabular-nums text-[#1f1a15] sm:text-3xl">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a7c6c]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone, city, tag, or notes…"
            className="h-11 w-full rounded-xl border border-[#e6dfd1] bg-white pl-10 pr-4 text-base outline-none focus:border-[#9a7230] sm:text-sm"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              ["all", "All"],
              ["vip", "VIP"],
              ["repeat", "Repeat"],
              ["cart", "Has Cart"],
              ["pending", "Pending Order"],
              ["followup", "Follow-up"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSegment(id)}
              className={`shrink-0 rounded-full border px-3.5 py-2 text-[11px] font-semibold transition ${
                segment === id
                  ? "border-[#241b16] bg-[#241b16] text-[#f7f4ed]"
                  : "border-[#e6dfd1] bg-white text-[#5b5248] hover:border-[#9a7230]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#e6dfd1] bg-white py-16 text-sm text-[#6b6054]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading customers…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#e6dfd1] bg-white p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-[#9a7230]" />
          <p className="mt-3 text-sm font-medium text-[#1f1a15]">No customers match this view.</p>
          <p className="mt-1 text-xs text-[#6b6054]">
            Signed-in buyers, cart owners, and order contacts appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-[#e6dfd1] bg-white p-4 transition hover:border-[#9a7230]/50 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#1f1a15]">
                      {c.displayName || c.email || "Guest / Account"}
                    </p>
                    {c.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#f3ece0] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6d5326]"
                      >
                        {tag}
                      </span>
                    ))}
                    {c.activeCartItems > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        <ShoppingBag className="h-3 w-3" /> {c.activeCartItems} in bag
                      </span>
                    )}
                  </div>
                  <p className="mt-1 break-all text-xs text-[#6b6054]">
                    {c.email || "No email"} {c.phone ? `· ${c.phone}` : ""} {c.cityState ? `· ${c.cityState}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-[#4f463c]">
                    {c.totalOrders} order{c.totalOrders === 1 ? "" : "s"} ({c.paidOrders} paid
                    {c.pendingOrders > 0 ? `, ${c.pendingOrders} pending` : ""}) · Last order:{" "}
                    {formatShortDate(c.lastOrderAt)}
                    {c.followUpAt ? ` · Follow-up: ${formatShortDate(c.followUpAt)}` : ""}
                  </p>
                  {c.notes && (
                    <p className="mt-2 rounded-lg border border-[#eee7da] bg-[#faf7f1] px-3 py-2 text-xs text-[#5b5248]">
                      {c.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <div className="mr-2 text-left sm:text-right">
                    <p className="font-serif text-xl lining-nums tabular-nums text-[#1f1a15]">
                      {formatCurrency(Math.round(c.lifetimeSpendPaise / 100))}
                    </p>
                    {c.refundedPaise > 0 && (
                      <p className="text-[11px] text-rose-700">
                        -{formatCurrency(Math.round(c.refundedPaise / 100))} refunded
                      </p>
                    )}
                  </div>
                  {c.phone && (
                    <a
                      href={whatsAppHref(c)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#1f6f4a] px-3 text-xs font-semibold text-white hover:bg-[#185a3b]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  )}
                  {c.email && (
                    <a
                      href={`mailto:${encodeURIComponent(c.email)}`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#e6dfd1] px-3 text-xs text-[#1f1a15] hover:border-[#9a7230]"
                    >
                      <Mail className="h-3.5 w-3.5" /> Email
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openCustomer(c)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#241b16] px-3.5 text-xs font-semibold text-[#f7f4ed] hover:bg-[#9a7230]"
                  >
                    <Tag className="h-3.5 w-3.5" /> Notes / Tag
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSelected(null)}
        >
          <form
            onSubmit={(e) => void saveCrm(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-t-3xl bg-[#faf7f1] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e6dfd1] pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9a7230]">
                  Private Admin CRM
                </p>
                <h2 className="mt-1 font-serif text-2xl font-light text-[#1f1a15]">
                  {selected.displayName || selected.email}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6dfd1] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5b5248]">Tags</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRESET_TAGS.map((tag) => {
                  const active = editTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-[#9a7230] bg-[#9a7230] text-white"
                          : "border-[#e6dfd1] bg-white text-[#4f463c] hover:border-[#9a7230]"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#5b5248]">
                <Calendar className="h-3.5 w-3.5" /> Follow-up Date (Optional)
              </span>
              <input
                type="date"
                value={editFollowUp}
                onChange={(e) => setEditFollowUp(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#e6dfd1] bg-white px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#5b5248]">
                Private Notes (Never visible to customer)
              </span>
              <textarea
                rows={4}
                maxLength={2000}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Bridal preferences, blouse sizing, callback notes, refund context…"
                className="mt-1 w-full rounded-xl border border-[#e6dfd1] bg-white px-3.5 py-2.5 text-base outline-none focus:border-[#9a7230] sm:text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-11 rounded-xl border border-[#e6dfd1] bg-white px-4 text-xs font-semibold text-[#4f463c]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#241b16] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#f7f4ed] hover:bg-[#9a7230] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save CRM
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

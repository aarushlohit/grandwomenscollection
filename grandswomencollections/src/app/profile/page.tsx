"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { sendEmailVerification, updateProfile } from "firebase/auth";
import { CheckCircle2, MailCheck, ShieldAlert } from "lucide-react";
import { AccountEmptyState, AccountShell } from "@/components/site/account-shell";
import { useAuth } from "@/components/auth-provider";
import { useCartSync } from "@/components/cart-sync-provider";
import { useCartStore } from "@/store/use-cart-store";

export default function ProfilePage() {
  const { user, loading, configured, signOut } = useAuth();
  const { getIdToken } = useCartSync();
  const profile = useCartStore((state) => state.profile);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(profile?.displayName || user.displayName || "");
    setPhone(profile?.phone || "");
  }, [user, profile]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await fetch("/api/account/profile", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          profile?: { displayName?: string; phone?: string };
        };
        if (!cancelled && data.profile) {
          if (data.profile.displayName) setDisplayName(data.profile.displayName);
          if (data.profile.phone) setPhone(data.profile.phone);
        }
      } catch {
        // Keep current auth display values.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, getIdToken]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setStatusMessage("");
    setErrorMessage("");
    try {
      const trimmedName = displayName.trim().slice(0, 120);
      const token = await getIdToken();
      if (!token) {
        setErrorMessage("Please sign in again to update your profile.");
        return;
      }
      await updateProfile(user, { displayName: trimmedName });
      const res = await fetch("/api/account/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName: trimmedName, phone: phone.trim() }),
      });
      if (!res.ok) {
        setErrorMessage("Could not update profile right now. Please try again.");
        return;
      }
      const data = (await res.json()) as { profile?: typeof profile };
      if (data.profile) {
        useCartStore.getState().applyServerSnapshot({ profile: data.profile });
      }
      setStatusMessage("Profile updated.");
    } catch {
      setErrorMessage("Could not update profile right now. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResendVerification() {
    if (!user) return;
    setErrorMessage("");
    try {
      await sendEmailVerification(user);
      setVerificationSent(true);
    } catch {
      setErrorMessage("Could not send verification email right now. Please try again shortly.");
    }
  }

  return (
    <AccountShell eyebrow="Private client area" title="Your profile" active="/profile">
      {loading ? (
        <div className="border-y border-ink/10 py-14 text-sm text-ink/55 dark:border-cream/10 dark:text-cream/55">
          Loading your wardrobe profile…
        </div>
      ) : !user ? (
        <div>
          <AccountEmptyState
            title="Make Grand your own."
            description={
              configured
                ? "Your personal details, delivery addresses, saved bag, and order history will appear here after you sign in."
                : "Firebase client configuration (.env.local) is not configured yet. Sign in will be available once NEXT_PUBLIC_FIREBASE_* variables are set."
            }
          />
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login?next=/profile" className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark dark:bg-cream dark:text-ink">
              Sign in
            </Link>
            <Link href="/register?next=/profile" className="inline-flex min-h-12 items-center rounded-md border border-ink/15 px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-gold dark:border-cream/15 dark:text-cream">
              Create account
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8 border-t border-ink/10 pt-8 dark:border-cream/10">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink/10 bg-[#f8f5ef] p-6 dark:border-cream/10 dark:bg-[#15130f]">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-dark dark:text-gold">Signed in as</p>
              <p className="mt-1 font-serif text-2xl text-ink dark:text-cream">{user.displayName || user.email}</p>
              <p className="mt-1 text-xs text-ink/60 dark:text-cream/60">{user.email}</p>
            </div>
            <div className="flex items-center gap-3">
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <MailCheck className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {verificationSent ? "Verification sent" : "Verify email"}
                </button>
              )}
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-10 rounded-full border border-ink/15 px-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink hover:bg-ink hover:text-cream dark:border-cream/15 dark:text-cream dark:hover:bg-cream dark:hover:text-ink"
              >
                Sign out
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="max-w-lg space-y-5">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/60 dark:text-cream/60">Full name</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                maxLength={120}
                className="glass-input mt-2 w-full rounded-xl px-4 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/60 dark:text-cream/60">Phone number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="glass-input mt-2 w-full rounded-xl px-4 text-sm"
              />
            </div>
            {statusMessage && (
              <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> {statusMessage}
              </p>
            )}
            {errorMessage && <p role="alert" className="text-sm text-danger">{errorMessage}</p>}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream hover:bg-gold-dark disabled:opacity-50 dark:bg-cream dark:text-ink"
            >
              {saving ? "Saving…" : "Save details"}
            </button>
          </form>
        </div>
      )}
    </AccountShell>
  );
}

"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from "firebase/auth";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { env } from "@/lib/env";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { backend } from "@/lib/firebase/backend";
import { safeNextPath } from "@/lib/safe-redirect";
import { TURNSTILE_SITE_KEY, TurnstileWidget, type TurnstileHandle } from "@/components/site/turnstile-widget";

const authMessages: Record<string, string> = {
  "auth/invalid-credential": "The email or password does not match our records.",
  "auth/email-already-in-use": "An account already exists for this email address.",
  "auth/weak-password": "Choose a password with at least six characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/popup-closed-by-user": "Google sign-in popup closed before finishing. Allow popups and third-party cookies for this site, or sign in with email and password below.",
  "auth/cancelled-popup-request": "Google sign-in was cancelled. Please try again.",
  "auth/popup-blocked": "Your browser blocked the sign-in popup. Please allow popups for gwcdesigns.in or sign in with email and password below.",
  "auth/unauthorized-domain": "This domain is not yet authorized in Firebase Authentication.",
  "auth/operation-not-allowed": "Google sign-in is not enabled yet in Firebase Console.",
  "auth/account-exists-with-different-credential": "An account already exists with this email using a different sign-in method.",
};

async function hashAccountIdentifier(emailAddress: string): Promise<string> {
  const encoded = new TextEncoder().encode(emailAddress.trim().toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function recordFailedLogin(emailAddress: string): Promise<void> {
  try {
    await backend.recordClientSecurityEvent({
      type: "failed-login",
      route: "/login",
      accountHash: await hashAccountIdentifier(emailAddress),
    });
  } catch {
    // Authentication errors must still be returned even if security telemetry is unavailable.
  }
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export function AuthForm({
  mode,
  nextPath,
}: {
  mode: "login" | "register";
  nextPath?: string;
}) {
  const router = useRouter();
  const redirectTarget = safeNextPath(nextPath, "/profile");
  const isCheckoutFlow = redirectTarget === "/checkout" || redirectTarget === "/cart";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [googleErrorCode, setGoogleErrorCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  const isSameOriginAuth = () =>
    typeof window !== "undefined" &&
    Boolean(env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN) &&
    env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN === window.location.hostname;

  const isLikelyInAppBrowser = () =>
    typeof navigator !== "undefined" &&
    /Instagram|FBAN|FBAV|WhatsApp|Line\/|;\s*wv\)/i.test(navigator.userAgent);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    let active = true;
    try {
      const auth = getFirebaseAuth();
      void getRedirectResult(auth)
        .then((result) => {
          if (!active || !result?.user) return;
          router.push(redirectTarget);
          router.refresh();
        })
        .catch((caught: unknown) => {
          if (!active) return;
          const code = typeof caught === "object" && caught && "code" in caught ? String(caught.code) : "";
          console.warn("[auth] Google redirect sign-in failed:", code || "unknown");
          setGoogleErrorCode(code);
          setGoogleError(authMessages[code] ?? "Google sign-in could not be completed. Please try again.");
        });
    } catch {
      // Ignore if auth cannot initialize in this environment.
    }
    return () => {
      active = false;
    };
  }, [router, redirectTarget]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (mode === "login") {
        // Attempt role-based admin sign-in first. Non-admin credentials return 401 and fall through to customer login.
        try {
          const adminRes = await fetch("/api/admin/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: email.trim(),
              password,
              ...(turnstileToken ? { "cf-turnstile-response": turnstileToken } : {}),
            }),
          });
          if (adminRes.ok) {
            const adminData = (await adminRes.json()) as {
              authenticated?: boolean;
              user?: { email?: string; role?: string };
            };
            if (
              adminData.authenticated &&
              (adminData.user?.role === "super_admin" || adminData.user?.role === "admin")
            ) {
              window.location.assign("/admin");
              return;
            }
          }
        } catch {
          // Fall through to standard customer auth.
        }
      }

      const auth = getFirebaseAuth();
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(credential.user, { displayName: name.trim() });
        await sendEmailVerification(credential.user);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      router.push(redirectTarget);
      router.refresh();
    } catch (caught) {
      const code = typeof caught === "object" && caught && "code" in caught ? String(caught.code) : "";
      if (mode === "login") await recordFailedLogin(email);
      setError(
        authMessages[code] ??
          (mode === "login"
            ? "The email or password does not match our records."
            : "We could not complete your request. Please try again."),
      );
    } finally {
      setLoading(false);
      turnstileRef.current?.reset();
    }
  }

  async function continueWithGoogle(forceRedirect = false) {
    setError("");
    setGoogleError("");
    setGoogleErrorCode("");
    if (!isFirebaseConfigured()) {
      setGoogleError("Firebase authentication is not configured yet.");
      return;
    }
    setGoogleLoading(true);
    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      if (forceRedirect || (isSameOriginAuth() && isLikelyInAppBrowser())) {
        await signInWithRedirect(auth, provider);
        return;
      }
      await signInWithPopup(auth, provider);
      router.push(redirectTarget);
      router.refresh();
    } catch (caught) {
      const code = typeof caught === "object" && caught && "code" in caught ? String(caught.code) : "";
      console.warn("[auth] Google sign-in failed:", code || "unknown");
      if (
        isSameOriginAuth() &&
        (code === "auth/popup-blocked" || code === "auth/cancelled-popup-request")
      ) {
        try {
          const auth = getFirebaseAuth();
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: "select_account" });
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          const rCode =
            typeof redirectErr === "object" && redirectErr && "code" in redirectErr
              ? String(redirectErr.code)
              : "";
          setGoogleErrorCode(rCode);
          setGoogleError(authMessages[rCode] ?? "Google sign-in could not be completed. Please try again.");
          return;
        }
      }
      setGoogleErrorCode(code);
      setGoogleError(authMessages[code] ?? "Google sign-in could not be completed. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = loading || googleLoading;

  return (
    <div className="space-y-6">
      {isCheckoutFlow && (
        <div className="rounded-2xl border border-[#b98a3d]/35 bg-[#b98a3d]/8 px-4 py-3 text-xs leading-5 text-[#5b441f] dark:text-[#e5c27a]">
          Sign in to continue to checkout. Your current bag will be preserved and appended to any previous items saved on your account.
        </div>
      )}
      <button
        type="button"
        onClick={() => void continueWithGoogle(false)}
        disabled={busy}
        className="flex min-h-14 w-full items-center justify-center gap-3 rounded-full border border-[#171310]/18 bg-white px-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#171310] shadow-sm transition-colors hover:border-[#b98a3d] hover:bg-[#faf7f1] disabled:opacity-60"
      >
        {googleLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
        <span>{googleLoading ? "Connecting to Google…" : "Continue with Google"}</span>
      </button>
      {googleError && (
        <div
          role="alert"
          className="space-y-2 border-y border-[#9a3f32]/20 bg-[#9a3f32]/5 px-2 py-3 text-xs leading-5 text-[#81372d] dark:text-[#f2b8ae]"
        >
          <p>{googleError}</p>
          {isSameOriginAuth() &&
            (googleErrorCode === "auth/popup-closed-by-user" ||
              googleErrorCode === "auth/popup-blocked") && (
              <button
                type="button"
                onClick={() => void continueWithGoogle(true)}
                disabled={busy}
                className="font-semibold underline underline-offset-4 hover:opacity-80"
              >
                Continue without popup (redirect)
              </button>
            )}
        </div>
      )}

      <div className="flex items-center gap-4">
        <span className="h-px flex-1 bg-[#171310]/12 dark:bg-white/12" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#716b63]">or</span>
        <span className="h-px flex-1 bg-[#171310]/12 dark:bg-white/12" />
      </div>

      <form onSubmit={submit} className="space-y-7">
        {mode === "register" && <EditorialField label="Full name" value={name} onChange={setName} autoComplete="name" />}
        <EditorialField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <div className="relative">
          <EditorialField
            label={mode === "register" ? "Create password" : "Password"}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={setPassword}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            minimumLength={mode === "register" ? 12 : 6}
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute bottom-0 right-0 flex h-12 w-11 items-center justify-center text-[#716b63]"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {mode === "register" && <p className="-mt-3 text-xs leading-5 text-[#716b63]">At least 12 characters. Your wardrobe stays private.</p>}
        {mode === "login" && TURNSTILE_SITE_KEY && (
          <TurnstileWidget
            ref={turnstileRef}
            action="admin_login"
            onToken={setTurnstileToken}
          />
        )}
        {error && <p role="alert" className="border-y border-[#9a3f32]/20 bg-[#9a3f32]/5 px-1 py-3 text-sm text-[#81372d] dark:text-[#f2b8ae]">{error}</p>}
        <button
          disabled={busy}
          className="group flex min-h-14 w-full items-center justify-between rounded-full bg-[#241b16] px-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f7f4ed] transition-transform duration-150 hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60"
        >
          <span>{loading ? "Please wait" : mode === "register" ? "Create my wardrobe" : "Enter my wardrobe"}</span>
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
        </button>
      </form>
    </div>
  );
}

function EditorialField({ label, type = "text", value, onChange, autoComplete, minimumLength }: { label: string; type?: string; value: string; onChange: (value: string) => void; autoComplete: string; minimumLength?: number }) {
  const isPassword = autoComplete.includes("password");
  return (
    <label className="block">
      <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#716b63]">{label}</span>
      <input
        required
        minLength={minimumLength}
        maxLength={isPassword ? 128 : type === "email" ? 254 : 120}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        className="mt-2 h-12 w-full border-b border-[#171310]/18 bg-transparent pr-11 text-base text-[#171310] outline-none transition-colors focus:border-[#b98a3d] dark:border-white/20 dark:text-[#f7f4ed]"
      />
    </label>
  );
}

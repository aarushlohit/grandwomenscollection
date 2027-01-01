import Link from "next/link";
import { AuthShell } from "@/components/site/auth-shell";
import { AuthForm } from "@/components/site/auth-form";
import { safeNextPath } from "@/lib/safe-redirect";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = params.next ? safeNextPath(params.next, "/profile") : undefined;
  const registerHref = safeNext ? `/register?next=${encodeURIComponent(safeNext)}` : "/register";

  return (
    <AuthShell
      bright
      eyebrow="Private client access"
      title="Welcome back."
      description="Sign in to view your orders, saved pieces and personal styling recommendations."
      footer={
        <>
          New to Grand?{" "}
          <Link href={registerHref} className="font-semibold text-[#171310] underline decoration-gold underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <AuthForm mode="login" nextPath={safeNext} />
      <div className="mt-5 text-right">
        <Link href="/forgot-password" className="text-xs text-[#574f47] underline decoration-[#171310]/25 underline-offset-4 hover:text-[#171310]">
          Forgot your password?
        </Link>
      </div>
    </AuthShell>
  );
}

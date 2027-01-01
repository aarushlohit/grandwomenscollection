import Link from "next/link";
import { AuthShell } from "@/components/site/auth-shell";
import { AuthForm } from "@/components/site/auth-form";
import { safeNextPath } from "@/lib/safe-redirect";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = params.next ? safeNextPath(params.next, "/profile") : undefined;
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login";

  return (
    <AuthShell
      eyebrow="Join the house"
      title="Your Grand wardrobe."
      description="Create an account for faster checkout, private wishlists and thoughtful recommendations."
      footer={
        <>
          Already a client?{" "}
          <Link href={loginHref} className="font-semibold text-ink underline decoration-gold underline-offset-4 dark:text-cream">
            Sign in
          </Link>
        </>
      }
    >
      <AuthForm mode="register" nextPath={safeNext} />
    </AuthShell>
  );
}

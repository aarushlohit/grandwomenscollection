import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { AboutClient } from "@/components/site/about-client";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Our Story",
  description:
    "Discover the heritage, craftsmanship, and South Indian textile philosophy behind Grand Women's Collections.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const storefront = await readStorefrontConfig();

  return (
    <>
      <SiteHeader />
      <main className="bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <AboutClient initialStorefront={storefront} />
      </main>
      <SiteFooter />
    </>
  );
}

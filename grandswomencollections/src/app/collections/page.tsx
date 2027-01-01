import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CollectionsClient } from "@/components/site/collections-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Collections",
  description: "Curated seasonal narratives and heritage edits at Grand Women's Collections.",
  alternates: { canonical: "/collections" },
};

export default function CollectionsPage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <CollectionsClient />
      </main>
      <SiteFooter />
    </>
  );
}

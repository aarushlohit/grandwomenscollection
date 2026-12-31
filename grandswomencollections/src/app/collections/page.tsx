import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Collections",
  description: "Curated seasonal narratives and heritage edits at Grand Women's Collections.",
  alternates: { canonical: "/collections" },
};

export default async function CollectionsPage() {
  const storefront = await readStorefrontConfig();
  const collections = storefront.collections;

  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <section className="mx-auto max-w-[1380px] px-5 pb-24 pt-10 md:px-8 xl:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
            House narratives
          </p>
          <h1 className="mt-4 max-w-[12ch] font-serif text-[clamp(3.2rem,7vw,6.8rem)] font-light leading-[0.88] tracking-[-0.04em]">
            Collections with a point of view.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[#5b5248] dark:text-[#eee9de]/65">
            Seasonal stories and permanent signatures, composed dynamically inside the boutique.
          </p>

          {collections.length === 0 ? (
            <div className="mt-16 flex flex-col items-center justify-center rounded-[28px] border border-[#281e16]/10 bg-white/60 px-6 py-24 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
                <Sparkles className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-serif text-3xl font-light">Collections are being curated.</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
                No collections are published yet. New seasonal edits will appear here as soon as they are added from the Admin Panel.
              </p>
              <Link
                href="/shop"
                className="mt-7 inline-flex min-h-11 items-center rounded-full bg-[#241b16] px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#f7f4ed] hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
              >
                Visit the shop
              </Link>
            </div>
          ) : (
            <div className="mt-16 space-y-6">
              {collections.map((collection, index) => (
                <Link
                  key={collection.id}
                  href={`/collections/${encodeURIComponent(collection.slug)}`}
                  className="group grid gap-5 border-t border-[#281e16]/12 pt-6 md:grid-cols-[0.55fr_1fr_0.9fr] md:items-center dark:border-white/12"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9b722f] dark:text-[#e2c282]">
                    {String(index + 1).padStart(2, "0")} {collection.season ? `· ${collection.season}` : ""}
                  </p>
                  <div className="relative aspect-[16/9] overflow-hidden rounded-[22px] bg-[#241b16]">
                    {collection.image ? (
                      <Image
                        src={collection.image}
                        alt={collection.title}
                        fill
                        className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                        sizes="(max-width:768px) 94vw, 45vw"
                      />
                    ) : (
                      <EditorialPlaceholder tone="dark" label={collection.title} />
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-4 py-3">
                    <div>
                      <h2 className="font-serif text-[clamp(2rem,3.6vw,3.4rem)] font-light leading-[0.95] tracking-[-0.03em]">
                        {collection.title}
                      </h2>
                      <p className="mt-3 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
                        {collection.description}
                      </p>
                    </div>
                    <ArrowDownRight className="h-5 w-5 shrink-0 text-[#b98a3d]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

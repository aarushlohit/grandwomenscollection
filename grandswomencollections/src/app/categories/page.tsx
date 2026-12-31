import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { readCatalog } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Categories",
  description: "Explore silk sarees, lehengas, occasionwear, and heritage jewellery categories.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const { categories } = await readCatalog();
  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <section className="mx-auto max-w-[1380px] px-5 pb-24 pt-10 md:px-8 xl:px-10">
          <div className="grid gap-8 md:grid-cols-[1.15fr_0.85fr] md:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
                The wardrobe
              </p>
              <h1 className="mt-4 font-serif text-[clamp(3.2rem,7vw,6.8rem)] font-light leading-[0.88] tracking-[-0.04em]">
                Find your occasion.
              </h1>
            </div>
            <p className="max-w-sm text-base leading-7 text-[#5b5248] dark:text-[#eee9de]/65">
              A visual index of silhouettes, craft, and moments worth dressing for.
            </p>
          </div>

          {categories.length === 0 ? (
            <div className="mt-16 flex flex-col items-center justify-center rounded-[28px] border border-[#281e16]/10 bg-white/60 px-6 py-24 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
                <Sparkles className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-serif text-3xl font-light">No categories published yet.</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
                Categories added from the Admin Panel will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-14 grid auto-rows-[260px] gap-5 md:grid-cols-12 md:auto-rows-[320px]">
              {categories.map((category, index) => (
                <Link
                  key={category.id}
                  href={`/category/${encodeURIComponent(category.slug)}`}
                  className={`group relative overflow-hidden rounded-[22px] bg-[#241b16] ${index % 5 === 0 ? "md:col-span-7 md:row-span-2" : index % 3 === 0 ? "md:col-span-7" : "md:col-span-5"}`}
                >
                  {category.image ? (
                    <Image
                      src={category.image}
                      alt={category.title}
                      fill
                      className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      sizes="(max-width:768px) 94vw, 55vw"
                    />
                  ) : (
                    <EditorialPlaceholder tone="dark" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f0a07]/90 via-[#0f0a07]/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 text-[#f7f4ed] md:p-8">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e5c27a]">
                        {category.description}
                      </p>
                      <h2 className="mt-2 font-serif text-[clamp(2rem,3.6vw,3.8rem)] font-light leading-none">
                        {category.title}
                      </h2>
                    </div>
                    <ArrowUpRight className="h-5 w-5 shrink-0" />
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

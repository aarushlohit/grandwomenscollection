"use client";

import Link from "next/link";
import { use } from "react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ProductCard } from "@/components/site/product-card";
import { useCatalog } from "@/components/catalog-provider";

export default function CollectionsSlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { products, storefront } = useCatalog();
  const collection = storefront.collections.find((c) => c.slug === slug);
  const collectionProducts = products.filter((p) => p.collection === slug);

  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] pt-20">
        <section className="relative overflow-hidden bg-[#1e1611] py-20 text-[#f7f4ed]">
          <div className="container relative z-10 py-12 text-center">
            {collection?.season && (
              <p className="text-[11px] uppercase tracking-[0.4em] text-[#e5c27a]">{collection.season}</p>
            )}
            <h1 className="mt-4 font-serif text-editorial text-[#f7f4ed]">
              {collection?.title ?? "Collection"}
            </h1>
            {collection?.description && (
              <p className="mx-auto mt-4 max-w-lg text-[15px] text-[#f7f4ed]/70">{collection.description}</p>
            )}
          </div>
        </section>

        <section className="container py-16">
          {collectionProducts.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {collectionProducts.map((product, i) => (
                <ProductCard key={product.id} product={product} index={i} />
              ))}
            </div>
          ) : (
            <div className="py-20 text-center">
              <p className="font-serif text-3xl text-ink/40 dark:text-cream/40">Coming soon</p>
              <p className="mt-2 text-sm text-ink/55 dark:text-cream/55">
                Products for this collection are being curated.
              </p>
              <Link
                href="/shop"
                className="mt-6 inline-flex rounded-full bg-[#241b16] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f7f4ed] hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
              >
                Browse all products
              </Link>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, Plus, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ProductCard } from "@/components/site/product-card";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { EditableImageOverlay } from "@/components/admin/editable-slot";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { useCatalog } from "@/components/catalog-provider";

const sortOptions = ["Featured", "Price: Low to High", "Price: High to Low", "Newest", "Best Rated"];

export default function ShopPage() {
  const { products, categories, loaded } = useCatalog();
  const { storefront, editing, updateDraft, openModal } = useInlineEdit();
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState("Featured");
  const [filtersOpen, setFiltersOpen] = useState(false);

  let filtered = products;
  if (query) {
    const q = query.toLowerCase();
    filtered = filtered.filter(
      (product) =>
        product.title.toLowerCase().includes(q) ||
        product.subtitle.toLowerCase().includes(q) ||
        product.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }
  if (selectedCategory) filtered = filtered.filter((product) => product.category === selectedCategory);
  if (sortBy === "Price: Low to High") filtered = [...filtered].sort((a, b) => a.price - b.price);
  if (sortBy === "Price: High to Low") filtered = [...filtered].sort((a, b) => b.price - a.price);
  if (sortBy === "Best Rated") filtered = [...filtered].sort((a, b) => b.rating - a.rating);

  const heroBanner = storefront.bridalEdit.image;

  return (
    <>
      <SiteHeader />
      <main className="pt-20">
        <section className="relative min-h-[52svh] overflow-hidden bg-[#1e1611]">
          {heroBanner ? (
            <Image
              src={heroBanner}
              alt="The Grand wardrobe"
              fill
              priority
              className="object-cover opacity-70"
              sizes="100vw"
            />
          ) : (
            <div className="absolute inset-0">
              <EditorialPlaceholder tone="dark" sublabel="Grand Women's Collections" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0f0a07]/85 via-[#0f0a07]/45 to-transparent" />
          <EditableImageOverlay
            label="Shop Header Banner"
            currentUrl={heroBanner}
            position="top-right"
            buttonLabel="Change Banner"
            onApply={(url) =>
              updateDraft((prev) => ({
                ...prev,
                bridalEdit: { ...prev.bridalEdit, image: url },
              }))
            }
          />
          <div className="container relative z-10 flex min-h-[52svh] items-end py-14 md:py-20">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.38em] text-[#e5c27a]" suppressHydrationWarning>
                The Grand edit · {new Date().getFullYear()}
              </p>
              <h1 className="mt-4 max-w-4xl font-serif text-[clamp(3.6rem,9vw,7.8rem)] font-light leading-[0.82] tracking-[-0.045em] text-[#f7f4ed]">
                The Grand<br /><em className="font-light text-[#e5c27a]">wardrobe.</em>
              </h1>
              <p className="mt-6 max-w-md text-sm leading-6 text-[#f7f4ed]/85 md:text-base">
                Pure silks, considered tailoring, and ceremonial pieces curated for modern Indian wardrobes.
              </p>
            </div>
          </div>
        </section>

        <section className="container py-14 md:py-20">
          <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[250px_minmax(0,1fr)] xl:gap-16">
            <aside className="hidden lg:block">
              <div className="sticky top-28">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#9b722f]">Explore the edit</p>
                <div className="mt-6 border-t border-[#171310]/10">
                  {[null, ...categories].map((category) => (
                    <button
                      key={category?.id ?? "all"}
                      onClick={() => setSelectedCategory(category?.slug ?? null)}
                      className={`flex min-h-12 w-full items-center justify-between border-b border-[#171310]/10 text-left text-sm transition-colors ${selectedCategory === category?.slug ? "font-medium text-[#171310]" : "text-[#716b63] hover:text-[#171310]"}`}
                    >
                      <span>{category?.title ?? "View all"}</span>
                      {selectedCategory === category?.slug && <span className="h-1.5 w-1.5 rounded-full bg-[#b98a3d]" />}
                    </button>
                  ))}
                </div>
                <p className="mt-8 max-w-[190px] font-serif text-2xl font-light leading-tight text-[#171310]/70">
                  Objects of craft, chosen slowly.
                </p>
              </div>
            </aside>

            <div className="min-w-0">
              <div className="border-b border-[#171310]/12 pb-6">
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                  <div className="relative w-full max-w-2xl">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#716b63]">
                      Search the wardrobe
                    </p>
                    <Search className="pointer-events-none absolute bottom-3 left-0 h-5 w-5 text-[#171310]" strokeWidth={1.3} />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Saree, bridal, silk…"
                      className="h-12 w-full border-b border-[#171310]/20 bg-transparent pl-8 pr-10 font-serif text-2xl text-[#171310] outline-none transition-colors placeholder:text-[#171310]/30 focus:border-[#b98a3d] md:text-3xl"
                    />
                    {query && (
                      <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute bottom-0 right-0 flex h-12 w-11 items-center justify-center text-[#716b63]">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <button onClick={() => setFiltersOpen((open) => !open)} className="flex min-h-11 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] lg:hidden">
                      <SlidersHorizontal className="h-4 w-4" /> Filter
                    </button>
                    <div className="relative shrink-0">
                      <select
                        value={sortBy}
                        onChange={(event) => setSortBy(event.target.value)}
                        aria-label="Sort products"
                        style={{ WebkitAppearance: "none", MozAppearance: "none", appearance: "none" }}
                        className="min-h-11 appearance-none bg-transparent pl-3 pr-8 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#171310] outline-none"
                      >
                        {sortOptions.map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
                    </div>
                  </div>
                </div>
                {filtersOpen && (
                  <div className="mt-5 flex flex-wrap gap-2 pb-1 lg:hidden">
                    {[null, ...categories].map((category) => (
                      <button
                        key={category?.id ?? "all"}
                        onClick={() => {
                          setSelectedCategory(category?.slug ?? null);
                          setFiltersOpen(false);
                        }}
                        className={`min-h-11 shrink-0 rounded-full border px-4 text-[10px] uppercase tracking-[0.12em] ${selectedCategory === category?.slug ? "border-[#241b16] bg-[#241b16] text-[#f7f4ed]" : "border-[#171310]/12"}`}
                      >
                        {category?.title ?? "All"}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-5 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#716b63] lining-nums tabular-nums">
                    {filtered.length} {filtered.length === 1 ? "piece" : "pieces"}
                  </p>
                  <div className="flex items-center gap-3">
                    {editing && (
                      <button
                        type="button"
                        onClick={() =>
                          openModal({
                            kind: "saree",
                            defaultCategorySlug: selectedCategory ?? undefined,
                          })
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#9a7230] px-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Saree
                      </button>
                    )}
                    {selectedCategory && (
                      <button onClick={() => setSelectedCategory(null)} className="text-[10px] uppercase tracking-[0.14em] underline underline-offset-4">
                        Clear filter
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {filtered.length > 0 ? (
                <div className="mt-9 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 xl:gap-x-7 xl:gap-y-16">
                  {filtered.map((product, index) => (
                    <ProductCard key={product.id} product={product} index={index} />
                  ))}
                </div>
              ) : !loaded ? (
                <div className="mt-9 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 xl:gap-x-7">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="space-y-3">
                      <div className="aspect-[3/4] animate-pulse rounded-[20px] bg-[#e6dfd1]" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-[#e6dfd1]" />
                      <div className="h-3 w-1/3 animate-pulse rounded bg-[#e6dfd1]" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-12 flex flex-col items-center justify-center rounded-[24px] border border-[#281e16]/10 bg-white/60 px-6 py-24 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f]">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <p className="mt-5 font-serif text-3xl font-light text-[#171310]">
                    {products.length === 0 ? "No items published yet." : "No pieces found."}
                  </p>
                  <p className="mt-2 max-w-md text-sm text-[#5b5248]">
                    {products.length === 0
                      ? "New sarees, lehengas, and jewellery are being curated. Check back soon or message us on WhatsApp for private previews."
                      : "Try another search term or clear your category filter."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

"use client";

import { use, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Loader2, Pencil, Plus } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ProductCard } from "@/components/site/product-card";
import { EditableImageOverlay } from "@/components/admin/editable-slot";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { useCatalog } from "@/components/catalog-provider";
import { formatCurrency } from "@/lib/utils";

export default function CollectionsSlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { products, refresh } = useCatalog();
  const { storefront, editing, openModal, saveDraft, showToast } = useInlineEdit();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const collectionIndex = storefront.collections.findIndex((c) => c.slug === slug);
  const collection = collectionIndex >= 0 ? storefront.collections[collectionIndex] : undefined;
  const collectionProducts = products.filter((p) => p.collection === slug);

  async function toggleProductInCollection(productId: string, currentlyIn: boolean) {
    setTogglingId(productId);
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collection: currentlyIn ? "" : slug }),
      });
      if (!res.ok) {
        showToast("error", "Could not update collection items.");
        return;
      }
      await refresh();
      showToast(
        "success",
        currentlyIn ? "Removed saree from this collection." : "Added saree to this collection!",
      );
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] pt-20">
        <section className="relative overflow-hidden bg-[#1e1611] py-20 text-[#f7f4ed]">
          {collection?.image && (
            <Image
              src={collection.image}
              alt={collection.title}
              fill
              className="object-cover opacity-45"
              sizes="100vw"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#120d09]/85 via-[#120d09]/55 to-[#120d09]/45" />
          {collection && (
            <EditableImageOverlay
              label={`${collection.title} Banner`}
              currentUrl={collection.image}
              position="top-right"
              buttonLabel="Change Banner"
              onApply={(url) => {
                void saveDraft({
                  ...storefront,
                  collections: storefront.collections.map((c, i) =>
                    i === collectionIndex ? { ...c, image: url } : c,
                  ),
                });
              }}
            />
          )}

          <div className="container relative z-10 py-12 text-center">
            {collection?.season && (
              <p className="text-[11px] uppercase tracking-[0.4em] text-[#e5c27a]">{collection.season}</p>
            )}
            <h1 className="mt-4 font-serif text-editorial text-[#f7f4ed]">
              {collection?.title ?? "Collection"}
            </h1>
            {collection?.description && (
              <p className="mx-auto mt-4 max-w-lg text-[15px] text-[#f7f4ed]/75">{collection.description}</p>
            )}
            {editing && collection && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    openModal({ kind: "collection", existing: collection, index: collectionIndex })
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#e5c27a]/65 bg-[#1b140e]/85 px-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#fce9b5]"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Title &amp; Story
                </button>
                <button
                  type="button"
                  onClick={() => openModal({ kind: "saree", defaultCollectionSlug: slug })}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#9a7230] px-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add New Saree Here
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="container py-16">
          {collectionProducts.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
              {collectionProducts.map((product, i) => (
                <ProductCard key={product.id} product={product} index={i} />
              ))}
            </div>
          ) : (
            <div className="py-16 text-center">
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

          {editing && collection && products.length > 0 && (
            <div className="mt-14 rounded-2xl border border-[#b98a3d]/35 bg-[#fbf8f2] p-5 sm:p-6 dark:bg-white/[0.04]">
              <h2 className="font-serif text-2xl font-light text-[#171310] dark:text-[#f7f4ed]">
                Choose sarees in &ldquo;{collection.title}&rdquo;
              </h2>
              <p className="mt-1 text-xs text-[#6b6259]">
                Tap any saree to add or remove it from this collection immediately.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => {
                  const included = product.collection === slug;
                  const busy = togglingId === product.id;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleProductInCollection(product.id, included)}
                      className={`flex min-h-16 items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                        included
                          ? "border-[#9a7230] bg-[#faf1df] text-[#1f1a15]"
                          : "border-[#1f1a15]/10 bg-white text-[#1f1a15] hover:border-[#9a7230]/40"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-[#e6dfd1]">
                          {product.images[0]?.url && (
                            <Image src={product.images[0].url} alt={product.title} fill className="object-cover" sizes="40px" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{product.title}</p>
                          <p className="text-xs text-[#6b6259] lining-nums tabular-nums">
                            {formatCurrency(product.price)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                          included
                            ? "border-[#9a7230] bg-[#9a7230] text-white"
                            : "border-[#1f1a15]/20 bg-white"
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : included ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 text-[#6b6259]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, FolderPlus, Pencil, Sparkles } from "lucide-react";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { optimizeImageUrl } from "@/lib/image-transform";
import { EditableImageOverlay } from "@/components/admin/editable-slot";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { useCatalog } from "@/components/catalog-provider";
import type { Category } from "@/types";

export function CategoriesClient({
  initialCategories,
  initialCoverMap,
}: {
  initialCategories: Category[];
  initialCoverMap: Record<string, string>;
}) {
  const { categories: liveCategories, products, loaded, refresh } = useCatalog();
  const { editing, openModal, showToast } = useInlineEdit();

  const categories = loaded ? liveCategories : initialCategories;
  const coverByCategory: Record<string, string> = { ...initialCoverMap };
  for (const product of products) {
    if (product.status === "draft") continue;
    const url = product.images[0]?.url;
    if (url && !coverByCategory[product.category]) {
      coverByCategory[product.category] = url;
    }
  }

  async function saveCover(category: Category, image: string) {
    const res = await fetch(`/api/admin/categories/${category.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
    });
    if (!res.ok) {
      showToast("error", "Could not update category cover photo.");
      return;
    }
    await refresh();
    showToast("success", `Updated cover photo for "${category.title}".`);
  }

  return (
    <section className="mx-auto max-w-[1380px] px-5 pb-24 pt-10 md:px-8 xl:px-10">
      <div className="grid gap-8 md:grid-cols-[1.15fr_0.85fr] md:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
            The wardrobe
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.8rem,7vw,6.8rem)] font-light leading-[0.88] tracking-[-0.04em]">
            Find your occasion.
          </h1>
        </div>
        <div className="flex flex-col items-start gap-4 md:items-end">
          <p className="max-w-sm text-base leading-7 text-[#5b5248] md:text-right dark:text-[#eee9de]/65">
            A visual index of silhouettes, craft, and moments worth dressing for.
          </p>
          {editing && (
            <button
              type="button"
              onClick={() => openModal({ kind: "category" })}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#9a7230] px-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-white shadow-md hover:bg-[#825e25]"
            >
              <FolderPlus className="h-4 w-4" /> New Category
            </button>
          )}
        </div>
      </div>

      {categories.length === 0 ? (
        <div className="mt-16 flex flex-col items-center justify-center rounded-[28px] border border-[#281e16]/10 bg-white/60 px-6 py-24 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
            <Sparkles className="h-5 w-5" />
          </span>
          <h2 className="mt-5 font-serif text-3xl font-light">No categories published yet.</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
            {editing
              ? "Tap below to add your first category directly here."
              : "New categories are being curated. Check back soon."}
          </p>
          {editing && (
            <button
              type="button"
              onClick={() => openModal({ kind: "category" })}
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#9a7230] px-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-white"
            >
              <FolderPlus className="h-4 w-4" /> Add Category
            </button>
          )}
        </div>
      ) : (
        <div className="mt-14 grid auto-rows-[260px] gap-5 md:grid-cols-12 md:auto-rows-[320px]">
          {categories.map((category, index) => {
            const cover = category.image || coverByCategory[category.slug] || "";
            return (
              <Link
                key={category.id}
                href={`/category/${encodeURIComponent(category.slug)}`}
                className={`group relative overflow-hidden rounded-[22px] bg-[#241b16] ${index % 5 === 0 ? "md:col-span-7 md:row-span-2" : index % 3 === 0 ? "md:col-span-7" : "md:col-span-5"}`}
              >
                {cover ? (
                  <Image
                    src={optimizeImageUrl(cover, 1000)}
                    alt={category.title}
                    fill
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    sizes="(max-width:768px) 94vw, 55vw"
                  />
                ) : (
                  <EditorialPlaceholder tone="dark" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0f0a07]/90 via-[#0f0a07]/35 to-transparent" />

                <EditableImageOverlay
                  label={`${category.title} Cover`}
                  currentUrl={category.image}
                  onApply={(url) => void saveCover(category, url)}
                />
                {editing && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openModal({ kind: "category", existing: category });
                    }}
                    className="absolute right-3 top-3 z-20 inline-flex min-h-9 items-center gap-1 rounded-full border border-[#e5c27a]/65 bg-[#1b140e]/90 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#fce9b5]"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                )}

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
            );
          })}
        </div>
      )}
    </section>
  );
}

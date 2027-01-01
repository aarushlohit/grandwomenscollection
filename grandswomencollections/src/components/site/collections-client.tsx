"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowDownRight, ArrowUp, FolderPlus, Pencil, Sparkles, Trash2 } from "lucide-react";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { optimizeImageUrl } from "@/lib/image-transform";
import { EditableImageOverlay } from "@/components/admin/editable-slot";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";

export function CollectionsClient() {
  const { storefront, editing, openModal, saveDraft } = useInlineEdit();
  const collections = storefront.collections;

  async function moveCollection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= collections.length) return;
    const copy = [...collections];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    await saveDraft({ ...storefront, collections: copy });
  }

  async function deleteCollection(id: string, title: string) {
    if (!window.confirm(`Delete collection "${title}"?`)) return;
    await saveDraft({
      ...storefront,
      collections: collections.filter((c) => c.id !== id),
    });
  }

  return (
    <section className="mx-auto max-w-[1380px] px-5 pb-24 pt-10 md:px-8 xl:px-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
            House narratives
          </p>
          <h1 className="mt-4 max-w-[12ch] font-serif text-[clamp(2.8rem,7vw,6.8rem)] font-light leading-[0.88] tracking-[-0.04em]">
            Collections with a point of view.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[#5b5248] dark:text-[#eee9de]/65">
            Seasonal stories and permanent signatures, composed dynamically inside the boutique.
          </p>
        </div>

        {editing && (
          <button
            type="button"
            onClick={() => openModal({ kind: "collection" })}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#9a7230] px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-white shadow-lg transition hover:bg-[#825e25]"
          >
            <FolderPlus className="h-4 w-4" />
            New Collection
          </button>
        )}
      </div>

      {collections.length === 0 ? (
        <div className="mt-16 flex flex-col items-center justify-center rounded-[28px] border border-[#281e16]/10 bg-white/60 px-6 py-20 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
            <Sparkles className="h-5 w-5" />
          </span>
          <h2 className="mt-5 font-serif text-3xl font-light">Collections are being curated.</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
            {editing
              ? "Tap below to create your first collection right here — upload a cover photo and name it."
              : "New seasonal edits are being prepared. Visit the shop to explore our latest pieces."}
          </p>
          {editing ? (
            <button
              type="button"
              onClick={() => openModal({ kind: "collection" })}
              className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#9a7230] px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#825e25]"
            >
              <FolderPlus className="h-4 w-4" /> Add First Collection
            </button>
          ) : (
            <Link
              href="/shop"
              className="mt-7 inline-flex min-h-11 items-center rounded-full bg-[#241b16] px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#f7f4ed] hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
            >
              Visit the shop
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-14 space-y-6">
          {collections.map((collection, index) => (
            <div
              key={collection.id}
              className="relative grid gap-5 border-t border-[#281e16]/12 pt-6 md:grid-cols-[0.55fr_1fr_0.9fr] md:items-center dark:border-white/12"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 md:block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9b722f] dark:text-[#e2c282]">
                  {String(index + 1).padStart(2, "0")} {collection.season ? `· ${collection.season}` : ""}
                </p>
                {editing && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openModal({ kind: "collection", existing: collection, index })}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[#9a7230]/40 bg-[#faf4e8] px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7d5b22]"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => void moveCollection(index, -1)}
                      aria-label="Move collection up"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#281e16]/15 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === collections.length - 1}
                      onClick={() => void moveCollection(index, 1)}
                      aria-label="Move collection down"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#281e16]/15 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCollection(collection.id, collection.title)}
                      aria-label={`Delete ${collection.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <Link
                href={`/collections/${encodeURIComponent(collection.slug)}`}
                className="group relative aspect-[16/9] overflow-hidden rounded-[22px] bg-[#241b16]"
              >
                {collection.image ? (
                  <Image
                    src={optimizeImageUrl(collection.image, 1100)}
                    alt={collection.title}
                    fill
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    sizes="(max-width:768px) 94vw, 45vw"
                  />
                ) : (
                  <EditorialPlaceholder tone="dark" label={collection.title} />
                )}
                <EditableImageOverlay
                  label={`${collection.title} Cover`}
                  currentUrl={collection.image}
                  onApply={(url) => {
                    void saveDraft({
                      ...storefront,
                      collections: collections.map((c, i) => (i === index ? { ...c, image: url } : c)),
                    });
                  }}
                />
              </Link>

              <Link
                href={`/collections/${encodeURIComponent(collection.slug)}`}
                className="group flex items-end justify-between gap-4 py-3"
              >
                <div>
                  <h2 className="font-serif text-[clamp(2rem,3.6vw,3.4rem)] font-light leading-[0.95] tracking-[-0.03em]">
                    {collection.title}
                  </h2>
                  <p className="mt-3 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
                    {collection.description}
                  </p>
                  {editing && (
                    <span className="mt-3 inline-block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9a7230] underline underline-offset-4">
                      Open to add/remove sarees →
                    </span>
                  )}
                </div>
                <ArrowDownRight className="h-5 w-5 shrink-0 text-[#b98a3d]" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart, Pencil, Star } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { optimizeImageUrl } from "@/lib/image-transform";
import { useWishlistStore } from "@/store/use-wishlist-store";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import type { Product } from "@/types";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const isWishlisted = useWishlistStore((s) => s.productIds.includes(product.id));
  const { editing, openModal } = useInlineEdit();
  const discount = product.compareAtPrice
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;
  const primaryImage = product.images[0];
  const secondaryImage = product.images[1];

  return (
    <motion.article
      initial={{ opacity: 0.96, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.2) }}
      className="h-full"
    >
      <Link href={`/shop/${product.slug}`} className="group flex h-full flex-col">
        <div className="relative aspect-[3/4] overflow-hidden rounded-[20px] bg-[#eee9de] shadow-[0_18px_40px_-24px_rgba(36,27,22,0.22)] ring-1 ring-[#281e16]/8 dark:bg-[#241b16] dark:ring-white/10">
          {primaryImage?.url ? (
            <>
              <Image
                src={optimizeImageUrl(primaryImage.url, 800)}
                alt={primaryImage.alt || product.title}
                fill
                className={`object-cover transition-[transform,opacity] duration-700 ease-luxury group-hover:scale-[1.03] ${secondaryImage?.url ? "group-hover:opacity-0" : ""}`}
                sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              />
              {secondaryImage?.url && (
                <Image
                  src={optimizeImageUrl(secondaryImage.url, 800)}
                  alt={secondaryImage.alt || product.title}
                  fill
                  className="scale-[1.015] object-cover opacity-0 transition-[transform,opacity] duration-700 ease-luxury group-hover:scale-100 group-hover:opacity-100"
                  sizes="(max-width: 768px) 50vw, 25vw"
                />
              )}
            </>
          ) : (
            <EditorialPlaceholder label={product.title} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

          {editing ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openModal({ kind: "saree", existing: product });
              }}
              className="absolute left-3 top-3 z-20 inline-flex min-h-9 items-center gap-1 rounded-full border border-[#e5c27a]/65 bg-[#1b140e]/90 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#fce9b5] shadow-md backdrop-blur-md hover:bg-[#9a7230] hover:text-white"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          ) : (
            discount > 0 && (
              <span className="absolute left-3 top-3 rounded-full bg-[#f7f3ec] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink shadow-sm">
                Save {discount}%
              </span>
            )
          )}

          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-black/10 bg-[#f7f3ec]/95 text-ink shadow-sm transition-colors duration-300 hover:bg-ink hover:text-cream"
          >
            <Heart
              className={`h-4 w-4 transition-colors ${
                isWishlisted ? "fill-rose-500 text-rose-500" : "text-ink/70"
              }`}
            />
          </button>

          <div className="absolute bottom-4 left-4 right-4 translate-y-2 opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
            <span className="flex w-full items-center justify-center rounded-full border border-white/30 bg-[#f7f4ed]/90 px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#171310] shadow-xl backdrop-blur-xl">
              Discover piece →
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-1 flex-col space-y-1 px-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9b722f] dark:text-[#e2c282]">
            {product.category || "Boutique"}
          </p>
          <h3 className="font-serif text-[clamp(1.2rem,1.8vw,1.5rem)] font-medium leading-tight text-[#171310] transition-colors group-hover:text-[#9b722f] dark:text-[#f7f4ed] dark:group-hover:text-[#e2c282]">
            {product.title}
          </h3>
          <p className="line-clamp-1 text-xs font-light text-[#5b5248] dark:text-cream/60">
            {product.subtitle}
          </p>
          <div className="mt-auto flex items-center justify-between pt-2">
            <div className="flex items-baseline gap-2">
              <p className="text-sm font-semibold text-[#171310] lining-nums tabular-nums dark:text-cream">
                {formatCurrency(product.price)}
              </p>
              {product.compareAtPrice && (
                <p className="text-xs text-[#716b63] line-through lining-nums tabular-nums dark:text-cream/45">
                  {formatCurrency(product.compareAtPrice)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-[#b98a3d] text-[#b98a3d]" />
              <span className="text-xs font-semibold text-[#4a423a] lining-nums tabular-nums dark:text-cream/75">
                {product.rating}
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}

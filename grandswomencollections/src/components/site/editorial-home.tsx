"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Plus, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { optimizeImageUrl } from "@/lib/image-transform";
import { EditableImageOverlay, EditableText } from "@/components/admin/editable-slot";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { useCatalog } from "@/components/catalog-provider";

const reveal = {
  initial: { opacity: 0, transform: "translateY(22px)" },
  whileInView: { opacity: 1, transform: "translateY(0)" },
  viewport: { once: true, amount: "some" as const },
  transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

const OCCASION_SPANS = [
  "md:col-span-5 md:row-span-2",
  "md:col-span-3",
  "md:col-span-4",
  "md:col-span-4",
  "md:col-span-3",
];

function safeHref(href: string | undefined): string {
  if (!href || !href.startsWith("/") || href.startsWith("//")) return "/shop";
  return href;
}

export function EditorialHome() {
  return (
    <div className="relative overflow-x-clip bg-[#f6f1e8] text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(65%_60%_at_25%_0%,rgba(185,138,61,0.14),transparent_70%),radial-gradient(50%_50%_at_85%_10%,rgba(120,82,45,0.08),transparent_70%)] dark:bg-[radial-gradient(65%_60%_at_25%_0%,rgba(185,138,61,0.16),transparent_70%)]"
      />
      <BrandStory />
      <Collections />
      <LegacyGrid />
      <Trending />
      <FeaturedEdit />
      <Craftsmanship />
      <Occasions />
      <Philosophy />
    </div>
  );
}

function BrandStory() {
  const { storefront, updateDraft } = useInlineEdit();
  const s = storefront.brandStory;
  return (
    <section className="editorial-section relative py-16 md:py-24 lg:py-28">
      <div className="mx-auto grid max-w-[1380px] items-center gap-12 px-5 md:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16 xl:gap-24 xl:px-10">
        <motion.div {...reveal} className="relative mx-auto w-full max-w-[580px] lg:mx-0">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-[#241b16] shadow-[0_32px_70px_-20px_rgba(36,27,22,0.22)] ring-1 ring-[#281e16]/10 dark:ring-white/10">
            {s.image ? (
              <Image
                src={optimizeImageUrl(s.image, 1100)}
                alt={s.eyebrow || "Grand Women’s Collections heritage"}
                fill
                className="object-cover object-top"
                sizes="(max-width:1024px) 92vw, 46vw"
              />
            ) : (
              <EditorialPlaceholder label={s.eyebrow || "Grand Women's Collections"} sublabel="Photo coming soon" />
            )}
            <EditableImageOverlay
              label="Brand Story Portrait"
              currentUrl={s.image}
              onApply={(url) =>
                updateDraft((prev) => ({
                  ...prev,
                  brandStory: { ...prev.brandStory, image: url },
                }))
              }
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#140e0a]/65 via-[#140e0a]/20 to-transparent" />

            <motion.div
              initial={{ opacity: 0, transform: "translateY(14px)" }}
              whileInView={{ opacity: 1, transform: "translateY(0)" }}
              viewport={{ once: true }}
              transition={{ duration: 0.65, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-4 rounded-2xl border border-white/20 bg-[#1c140e]/70 px-5 py-4 text-[#f7f4ed] shadow-[0_14px_38px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:bottom-6 sm:left-6 sm:right-6 sm:px-6"
            >
              <div>
                <p className="font-serif text-4xl font-normal leading-none tracking-[-0.02em] text-[#e5c27a] lining-nums tabular-nums sm:text-[42px]">
                  <EditableText
                    label="Heritage Badge Number"
                    value={s.badgeValue}
                    maxLength={20}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        brandStory: { ...prev.brandStory, badgeValue: val },
                      }))
                    }
                  >
                    {s.badgeValue}
                  </EditableText>
                </p>
                <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f7f4ed]/85">
                  <EditableText
                    label="Heritage Badge Label"
                    value={s.badgeLabel}
                    maxLength={80}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        brandStory: { ...prev.brandStory, badgeLabel: val },
                      }))
                    }
                  >
                    {s.badgeLabel}
                  </EditableText>
                </p>
              </div>
              <Link
                href="/about"
                aria-label="Read our heritage story"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#f7f4ed] transition-colors hover:bg-[#f7f4ed] hover:text-[#171310]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </motion.div>
          </div>
        </motion.div>

        <motion.div {...reveal} className="max-w-[600px]">
          <Kicker>
            <EditableText
              label="Story Eyebrow"
              value={s.eyebrow}
              maxLength={80}
              onApply={(val) =>
                updateDraft((prev) => ({
                  ...prev,
                  brandStory: { ...prev.brandStory, eyebrow: val },
                }))
              }
            >
              {s.eyebrow}
            </EditableText>
          </Kicker>
          <h2 className="mt-5 font-serif text-[clamp(2.9rem,5.4vw,5.4rem)] font-light leading-[0.94] tracking-[-0.035em] text-[#171310] dark:text-[#f7f4ed]">
            <EditableText
              label="Story Heading"
              value={s.heading}
              maxLength={120}
              onApply={(val) =>
                updateDraft((prev) => ({
                  ...prev,
                  brandStory: { ...prev.brandStory, heading: val },
                }))
              }
            >
              {s.heading}
            </EditableText>{" "}
            <em className="font-normal text-[#8e6727] dark:text-[#e2c282]">
              <EditableText
                label="Highlighted Word"
                value={s.emphasis}
                maxLength={80}
                onApply={(val) =>
                  updateDraft((prev) => ({
                    ...prev,
                    brandStory: { ...prev.brandStory, emphasis: val },
                  }))
                }
              >
                {s.emphasis}
              </EditableText>
            </em>
          </h2>
          <p className="mt-6 max-w-[34rem] text-[15px] leading-7 text-[#5b5248] sm:text-base sm:leading-8 dark:text-[#eee9de]/72">
            <EditableText
              label="Story Paragraph"
              value={s.body}
              multiline
              maxLength={600}
              onApply={(val) =>
                updateDraft((prev) => ({
                  ...prev,
                  brandStory: { ...prev.brandStory, body: val },
                }))
              }
            >
              {s.body}
            </EditableText>
          </p>

          <div className="mt-8 grid grid-cols-3 divide-x divide-[#281e16]/10 rounded-2xl border border-[#281e16]/10 bg-white/65 px-1 py-4 shadow-[0_14px_40px_-24px_rgba(36,27,22,0.18)] backdrop-blur-xl sm:px-4 sm:py-5 dark:divide-white/10 dark:border-white/10 dark:bg-white/[0.04]">
            {s.stats.map((stat, idx) => (
              <div key={`${stat.label}-${idx}`} className="px-2 text-center sm:px-5 sm:text-left">
                <p className="font-serif text-[clamp(1.25rem,4.8vw,2.45rem)] font-medium leading-none tracking-[-0.02em] text-[#9b722f] lining-nums tabular-nums dark:text-[#e2c282]">
                  <EditableText
                    label={`Highlight ${idx + 1} Value`}
                    value={stat.value}
                    maxLength={24}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        brandStory: {
                          ...prev.brandStory,
                          stats: prev.brandStory.stats.map((st, i) =>
                            i === idx ? { ...st, value: val } : st,
                          ),
                        },
                      }))
                    }
                  >
                    {stat.value}
                  </EditableText>
                </p>
                <p className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#665c52] sm:mt-2 sm:text-[10px] sm:tracking-[0.16em] dark:text-[#eee9de]/60">
                  <EditableText
                    label={`Highlight ${idx + 1} Label`}
                    value={stat.label}
                    maxLength={40}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        brandStory: {
                          ...prev.brandStory,
                          stats: prev.brandStory.stats.map((st, i) =>
                            i === idx ? { ...st, label: val } : st,
                          ),
                        },
                      }))
                    }
                  >
                    {stat.label}
                  </EditableText>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/shop"
              className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#241b16] px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#f7f4ed] shadow-[0_12px_28px_-10px_rgba(36,27,22,0.45)] transition-colors hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310] dark:hover:bg-[#e2c282]"
            >
              Shop collection <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/about"
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#281e16]/18 bg-white/60 px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#241b16] backdrop-blur-md transition-colors hover:border-[#b98a3d] hover:text-[#8e6727] dark:border-white/20 dark:bg-white/5 dark:text-[#f7f4ed]"
            >
              Our story
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Collections() {
  const { storefront, updateDraft } = useInlineEdit();
  return (
    <section className="relative border-t border-[#281e16]/8 py-16 md:py-24 dark:border-white/10">
      <div className="mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
        <motion.div
          {...reveal}
          className="flex flex-col justify-between gap-6 md:flex-row md:items-end"
        >
          <div>
            <Kicker>House collections</Kicker>
            <h2 className="mt-4 max-w-[14ch] font-serif text-[clamp(2.6rem,5vw,4.75rem)] font-light leading-[0.94] tracking-[-0.035em]">
              South Indian elegance, <em className="font-normal text-[#8e6727] dark:text-[#e2c282]">redefined.</em>
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-7 text-[#5b5248] sm:text-[15px] dark:text-[#eee9de]/65">
            Three worlds of craft. Each shaped by provenance, occasion, and the pleasure of dressing beautifully.
          </p>
        </motion.div>

        <div className="mt-10 grid gap-5 md:mt-14 md:grid-cols-3 md:gap-6">
          {storefront.houseCollections.map((story, idx) => (
            <motion.div key={story.id} {...reveal}>
              <EditorialImageLink
                title={story.title}
                note={story.note}
                copy={story.copy}
                image={story.image}
                href={safeHref(story.href)}
                aspect="aspect-[4/5]"
                onChangeImage={(url) =>
                  updateDraft((prev) => ({
                    ...prev,
                    houseCollections: prev.houseCollections.map((c, i) =>
                      i === idx ? { ...c, image: url } : c,
                    ),
                  }))
                }
                onChangeTitle={(val) =>
                  updateDraft((prev) => ({
                    ...prev,
                    houseCollections: prev.houseCollections.map((c, i) =>
                      i === idx ? { ...c, title: val } : c,
                    ),
                  }))
                }
                onChangeNote={(val) =>
                  updateDraft((prev) => ({
                    ...prev,
                    houseCollections: prev.houseCollections.map((c, i) =>
                      i === idx ? { ...c, note: val } : c,
                    ),
                  }))
                }
              />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function LegacyGrid() {
  const { storefront, updateDraft } = useInlineEdit();
  const cards = storefront.legacyCategories;
  if (cards.length === 0) return null;
  const patchCard = (idx: number, patch: { image?: string; title?: string; note?: string }) =>
    updateDraft((prev) => ({
      ...prev,
      legacyCategories: prev.legacyCategories.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
        <motion.div
          {...reveal}
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <Kicker>Curated categories</Kicker>
            <h2 className="mt-4 font-serif text-[clamp(2.6rem,5vw,4.75rem)] font-light leading-[0.94] tracking-[-0.035em]">
              Curated for <em className="font-normal text-[#8e6727] dark:text-[#e2c282]">your legacy.</em>
            </h2>
          </div>
          <Link
            href="/categories"
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-[#281e16]/15 bg-white/60 px-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#241b16] backdrop-blur-md transition-colors hover:border-[#b98a3d] dark:border-white/15 dark:bg-white/5 dark:text-[#f7f4ed]"
          >
            All categories <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </motion.div>

        <div className="mt-10 grid gap-5 md:mt-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-6">
          <motion.div {...reveal} className="h-full">
            <EditorialImageLink
              title={cards[0].title}
              note={cards[0].note}
              image={cards[0].image}
              href={safeHref(cards[0].href)}
              aspect="aspect-[4/5] lg:aspect-auto lg:h-full lg:min-h-[600px]"
              onChangeImage={(url) => patchCard(0, { image: url })}
              onChangeTitle={(val) => patchCard(0, { title: val })}
              onChangeNote={(val) => patchCard(0, { note: val })}
            />
          </motion.div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 lg:gap-5">
            {cards.slice(1).map((item, offset) => {
              const idx = offset + 1;
              return (
                <motion.div key={item.id} {...reveal}>
                  <EditorialImageLink
                    title={item.title}
                    note={item.note}
                    image={item.image}
                    href={safeHref(item.href)}
                    aspect="aspect-[16/10] lg:aspect-auto lg:h-[188px]"
                    compact
                    onChangeImage={(url) => patchCard(idx, { image: url })}
                    onChangeTitle={(val) => patchCard(idx, { title: val })}
                    onChangeNote={(val) => patchCard(idx, { note: val })}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Trending() {
  const { products, loaded } = useCatalog();
  const { editing, openModal } = useInlineEdit();
  const showcase = products.slice(0, 4);
  return (
    <section className="border-y border-[#281e16]/10 bg-[#efe9dc]/60 py-16 md:py-24 dark:border-white/10 dark:bg-white/[0.02]">
      <div className="mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
        <motion.div
          {...reveal}
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <Kicker>Curated for you</Kicker>
            <h2 className="mt-4 font-serif text-[clamp(2.6rem,4.8vw,4.5rem)] font-light leading-[0.96] tracking-[-0.035em]">
              Trending now.
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editing && (
              <button
                type="button"
                onClick={() => openModal({ kind: "saree" })}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#9a7230] px-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Saree
              </button>
            )}
            <Link
              href="/shop"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-[#241b16] px-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f7f4ed] transition-colors hover:bg-[#9b722f] dark:bg-[#f7f4ed] dark:text-[#171310]"
            >
              View all pieces <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.div>

        {showcase.length > 0 ? (
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:mt-12 md:grid-cols-4">
            {showcase.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        ) : !loaded ? (
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:mt-12 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="space-y-3">
                <div className="aspect-[3/4] animate-pulse rounded-[20px] bg-[#e6dfd1] dark:bg-white/5" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-[#e6dfd1] dark:bg-white/5" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-[#e6dfd1] dark:bg-white/5" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center justify-center rounded-[24px] border border-[#281e16]/10 bg-white/60 px-6 py-20 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b98a3d]/30 bg-[#b98a3d]/10 text-[#9b722f] dark:text-[#e5c27a]">
              <Sparkles className="h-5 w-5" />
            </span>
            <h3 className="mt-5 font-serif text-3xl font-light">New collection arriving soon.</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/60">
              Our curated sarees, lehengas, and heritage jewellery are being added dynamically. Check back shortly or message us on WhatsApp for private previews.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function FeaturedEdit() {
  const { storefront, updateDraft } = useInlineEdit();
  const b = storefront.bridalEdit;
  return (
    <section className="px-4 py-12 sm:px-6 md:px-8 md:py-16">
      <motion.div
        {...reveal}
        className="group relative mx-auto min-h-[500px] max-w-[1380px] overflow-hidden rounded-[28px] bg-[#1e1611] shadow-[0_30px_70px_-24px_rgba(36,27,22,0.3)] ring-1 ring-[#281e16]/10 md:min-h-[560px] dark:ring-white/10"
      >
        {b.image ? (
          <Image
            src={optimizeImageUrl(b.image, 1600)}
            alt={b.eyebrow || "The Bridal Edit"}
            fill
            className="object-cover transition-transform duration-1000 group-hover:scale-[1.03]"
            sizes="(max-width:1400px) 100vw, 1380px"
          />
        ) : (
          <div className="absolute inset-0">
            <EditorialPlaceholder tone="dark" sublabel="Photo coming soon" />
          </div>
        )}
        <EditableImageOverlay
          label="Bridal Edit Banner"
          currentUrl={b.image}
          position="top-right"
          buttonLabel={b.image ? "Change Banner" : "Add Banner"}
          onApply={(url) =>
            updateDraft((prev) => ({
              ...prev,
              bridalEdit: { ...prev.bridalEdit, image: url },
            }))
          }
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0a07]/90 via-[#0f0a07]/55 to-[#0f0a07]/15 md:bg-gradient-to-r md:from-[#0f0a07]/88 md:via-[#0f0a07]/50 md:to-transparent" />
        <div className="relative flex min-h-[500px] items-end p-7 text-[#f7f4ed] sm:p-12 md:min-h-[560px] md:items-center md:p-16">
          <div className="max-w-[580px]">
            <Kicker light>
              <EditableText
                label="Banner Eyebrow"
                value={b.eyebrow}
                maxLength={80}
                onApply={(val) =>
                  updateDraft((prev) => ({ ...prev, bridalEdit: { ...prev.bridalEdit, eyebrow: val } }))
                }
              >
                {b.eyebrow}
              </EditableText>
            </Kicker>
            <h2 className="mt-5 font-serif text-[clamp(2.8rem,5.4vw,5.25rem)] font-light leading-[0.94] tracking-[-0.035em]">
              <EditableText
                label="Banner Heading"
                value={b.heading}
                maxLength={140}
                onApply={(val) =>
                  updateDraft((prev) => ({ ...prev, bridalEdit: { ...prev.bridalEdit, heading: val } }))
                }
              >
                {b.heading}
              </EditableText>{" "}
              <em className="font-normal text-[#e5c27a]">
                <EditableText
                  label="Banner Highlight"
                  value={b.emphasis}
                  maxLength={80}
                  onApply={(val) =>
                    updateDraft((prev) => ({ ...prev, bridalEdit: { ...prev.bridalEdit, emphasis: val } }))
                  }
                >
                  {b.emphasis}
                </EditableText>
              </em>
            </h2>
            <p className="mt-5 max-w-md text-sm leading-7 text-[#f7f4ed]/80 sm:text-[15px]">
              <EditableText
                label="Banner Description"
                value={b.copy}
                multiline
                maxLength={400}
                onApply={(val) =>
                  updateDraft((prev) => ({ ...prev, bridalEdit: { ...prev.bridalEdit, copy: val } }))
                }
              >
                {b.copy}
              </EditableText>
            </p>
            <Link
              href={safeHref(b.href)}
              className="mt-8 inline-flex min-h-12 items-center gap-2.5 rounded-full border border-white/30 bg-white/14 px-7 text-[11px] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-xl transition-colors duration-200 hover:bg-[#f7f4ed] hover:text-[#171310]"
            >
              {b.ctaLabel} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

function Craftsmanship() {
  const { storefront, updateDraft } = useInlineEdit();
  return (
    <section className="relative overflow-hidden bg-[#1e1611] py-16 text-[#f7f4ed] md:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_55%_at_80%_15%,rgba(185,138,61,0.16),transparent_70%),radial-gradient(45%_45%_at_15%_85%,rgba(185,138,61,0.08),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
        <motion.div
          {...reveal}
          className="grid gap-6 md:grid-cols-[1.1fr_0.9fr] md:items-end"
        >
          <div>
            <Kicker light>Crafted in India</Kicker>
            <h2 className="mt-4 font-serif text-[clamp(2.6rem,5vw,4.75rem)] font-light leading-[0.94] tracking-[-0.035em]">
              Woven by hand.
              <br />
              <em className="font-normal text-[#e5c27a]">Made to be remembered.</em>
            </h2>
          </div>
          <p className="max-w-md text-sm leading-7 text-[#eee9de]/72 md:justify-self-end sm:text-[15px]">
            The softness of mulberry silk. The gleam of zari. The marks of human hands. Details that cannot be hurried.
          </p>
        </motion.div>

        <div className="mt-10 grid gap-6 md:mt-14 md:grid-cols-3">
          {storefront.craftItems.map((item, idx) => (
            <motion.figure key={item.id} {...reveal} className="group">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] bg-[#2a2019] ring-1 ring-white/10">
                {item.image ? (
                  <Image
                    src={optimizeImageUrl(item.image, 900)}
                    alt={item.title}
                    fill
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    sizes="(max-width:768px) 92vw, 33vw"
                  />
                ) : (
                  <EditorialPlaceholder tone="dark" label={item.title} sublabel="Photo coming soon" />
                )}
                <EditableImageOverlay
                  label={`${item.title} Photo`}
                  currentUrl={item.image}
                  onApply={(url) =>
                    updateDraft((prev) => ({
                      ...prev,
                      craftItems: prev.craftItems.map((c, i) =>
                        i === idx ? { ...c, image: url } : c,
                      ),
                    }))
                  }
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#16100c]/75 to-transparent" />
                <span className="absolute bottom-4 left-4 rounded-full border border-white/20 bg-[#1c140e]/65 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e5c27a] backdrop-blur-lg">
                  {item.tag}
                </span>
              </div>
              <figcaption className="mt-4">
                <h3 className="font-serif text-2xl font-light text-[#f7f4ed]">
                  <EditableText
                    label="Craft Title"
                    value={item.title}
                    maxLength={100}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        craftItems: prev.craftItems.map((c, i) =>
                          i === idx ? { ...c, title: val } : c,
                        ),
                      }))
                    }
                  >
                    {item.title}
                  </EditableText>
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-[#eee9de]/65">
                  <EditableText
                    label="Craft Caption"
                    value={item.copy}
                    multiline
                    maxLength={300}
                    onApply={(val) =>
                      updateDraft((prev) => ({
                        ...prev,
                        craftItems: prev.craftItems.map((c, i) =>
                          i === idx ? { ...c, copy: val } : c,
                        ),
                      }))
                    }
                  >
                    {item.copy}
                  </EditableText>
                </p>
              </figcaption>
            </motion.figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Occasions() {
  const { storefront, updateDraft } = useInlineEdit();
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
        <motion.div
          {...reveal}
          className="flex flex-col justify-between gap-4 md:flex-row md:items-end"
        >
          <div>
            <Kicker>The occasion directory</Kicker>
            <h2 className="mt-4 font-serif text-[clamp(2.6rem,4.8vw,4.5rem)] font-light leading-[0.96] tracking-[-0.035em]">
              Dress for the memory.
            </h2>
          </div>
          <p className="max-w-xs text-sm leading-6 text-[#5b5248] dark:text-[#eee9de]/65">
            A considered route into the collection, guided by where you are going.
          </p>
        </motion.div>
        <div className="mt-10 grid auto-rows-[240px] gap-4 md:mt-12 md:grid-cols-12 md:auto-rows-[280px] md:gap-5">
          {storefront.occasions.map((item, idx) => (
            <motion.div key={item.id} {...reveal} className={OCCASION_SPANS[idx % OCCASION_SPANS.length]}>
              <EditorialImageLink
                title={item.title}
                note={item.note}
                image={item.image}
                href={safeHref(item.href)}
                aspect="h-full"
                compact
                onChangeImage={(url) =>
                  updateDraft((prev) => ({
                    ...prev,
                    occasions: prev.occasions.map((o, i) =>
                      i === idx ? { ...o, image: url } : o,
                    ),
                  }))
                }
                onChangeTitle={(val) =>
                  updateDraft((prev) => ({
                    ...prev,
                    occasions: prev.occasions.map((o, i) =>
                      i === idx ? { ...o, title: val } : o,
                    ),
                  }))
                }
                onChangeNote={(val) =>
                  updateDraft((prev) => ({
                    ...prev,
                    occasions: prev.occasions.map((o, i) =>
                      i === idx ? { ...o, note: val } : o,
                    ),
                  }))
                }
              />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Philosophy() {
  const { storefront, updateDraft } = useInlineEdit();
  const p = storefront.philosophy;
  return (
    <section className="border-y border-[#281e16]/10 bg-[#efe9dc]/45 px-5 py-20 text-center md:py-28 dark:border-white/10 dark:bg-white/[0.02]">
      <motion.div {...reveal} className="mx-auto max-w-[920px]">
        <Kicker>{p.eyebrow}</Kicker>
        <blockquote className="mt-6 font-serif text-[clamp(2.6rem,6vw,5.6rem)] font-light leading-[0.96] tracking-[-0.035em] text-[#171310] dark:text-[#f7f4ed]">
          “
          <EditableText
            label="Philosophy Quote"
            value={p.quote}
            maxLength={160}
            onApply={(val) =>
              updateDraft((prev) => ({ ...prev, philosophy: { ...prev.philosophy, quote: val } }))
            }
          >
            {p.quote}
          </EditableText>{" "}
          <em className="font-normal text-[#8e6727] dark:text-[#e2c282]">
            <EditableText
              label="Quote Highlight"
              value={p.emphasis}
              maxLength={80}
              onApply={(val) =>
                updateDraft((prev) => ({ ...prev, philosophy: { ...prev.philosophy, emphasis: val } }))
              }
            >
              {p.emphasis}
            </EditableText>
          </em>
          ”
        </blockquote>
        <p className="mx-auto mt-6 max-w-md text-sm leading-7 text-[#5b5248] sm:text-base dark:text-[#eee9de]/65">
          <EditableText
            label="Quote Subtitle"
            value={p.subtitle}
            multiline
            maxLength={240}
            onApply={(val) =>
              updateDraft((prev) => ({ ...prev, philosophy: { ...prev.philosophy, subtitle: val } }))
            }
          >
            {p.subtitle}
          </EditableText>
        </p>
      </motion.div>
    </section>
  );
}

function Kicker({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <p
      className={`text-[11px] font-semibold uppercase tracking-[0.26em] ${
        light ? "text-[#e5c27a]" : "text-[#9b722f] dark:text-[#e2c282]"
      }`}
    >
      {children}
    </p>
  );
}

function EditorialImageLink({
  title,
  note,
  copy,
  image,
  href,
  aspect,
  compact = false,
  onChangeImage,
  onChangeTitle,
  onChangeNote,
}: {
  title: string;
  note?: string;
  copy?: string;
  image: string;
  href: string;
  aspect: string;
  compact?: boolean;
  onChangeImage?: (url: string) => void;
  onChangeTitle?: (val: string) => void;
  onChangeNote?: (val: string) => void;
}) {
  return (
    <Link
      href={href}
      className={`group relative block overflow-hidden rounded-[24px] bg-[#241b16] shadow-[0_24px_55px_-22px_rgba(36,27,22,0.22)] ring-1 ring-[#281e16]/8 dark:ring-white/10 ${aspect}`}
    >
      {image ? (
        <Image
          src={optimizeImageUrl(image, 1000)}
          alt={title}
          fill
          className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
          sizes="(max-width:768px) 94vw, 50vw"
        />
      ) : (
        <EditorialPlaceholder tone="dark" sublabel="Photo coming soon" />
      )}
      {onChangeImage && (
        <EditableImageOverlay
          label={`${title} Photo`}
          currentUrl={image}
          onApply={onChangeImage}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0a07]/92 via-[#0f0a07]/45 via-[48%] to-transparent" />
      <div
        className={`absolute inset-x-0 bottom-0 text-[#f7f4ed] ${
          compact ? "p-5 md:p-6" : "p-6 md:p-7"
        }`}
      >
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            {note !== undefined && (
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#e5c27a]">
                {onChangeNote ? (
                  <EditableText label="Card Label" value={note} maxLength={120} onApply={onChangeNote}>
                    {note}
                  </EditableText>
                ) : (
                  note
                )}
              </p>
            )}
            <h3
              className={`${note ? "mt-1.5" : ""} ${
                compact
                  ? "text-[clamp(1.5rem,2.3vw,2.1rem)]"
                  : "text-[clamp(1.75rem,2.6vw,2.6rem)]"
              } font-serif font-light leading-[1.02] tracking-[-0.02em]`}
            >
              {onChangeTitle ? (
                <EditableText label="Card Title" value={title} maxLength={120} onApply={onChangeTitle}>
                  {title}
                </EditableText>
              ) : (
                title
              )}
            </h3>
            {copy && (
              <p className="mt-2 max-w-[30ch] text-xs leading-5 text-[#f7f4ed]/78 sm:text-[13px]">
                {copy}
              </p>
            )}
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/12 text-[#f7f4ed] backdrop-blur-md transition-colors duration-200 group-hover:bg-[#f7f4ed] group-hover:text-[#171310]">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}

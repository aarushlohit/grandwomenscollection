import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ProductCard } from "@/components/site/product-card";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { InlineProductEditButton } from "@/components/site/inline-product-edit-button";
import { AddToCartButton } from "./add-to-cart-button";
import { readCatalog } from "@/lib/server/catalog-store";
import { serializeJsonLd } from "@/lib/server/security";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

const SITE_BASE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://grandwomenscollection.vercel.app";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { products } = await readCatalog();
  const product = products.find((item) => item.slug === slug && item.status !== "draft");
  if (!product) return { title: "Product Not Found" };
  return {
    title: product.title,
    description: product.description,
    alternates: { canonical: `/shop/${product.slug}` },
    openGraph: {
      title: product.title,
      description: product.description,
      images: product.images[0]?.url ? [product.images[0].url] : [],
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { products } = await readCatalog();
  const product = products.find((item) => item.slug === slug && item.status !== "draft");
  if (!product) notFound();
  const related = products
    .filter(
      (item) =>
        item.id !== product.id &&
        item.status !== "draft" &&
        (item.category === product.category ||
          (Boolean(product.collection) && item.collection === product.collection)),
    )
    .slice(0, 4);
  const discount = product.compareAtPrice
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    image: product.images.map((img) => img.url).filter(Boolean),
    sku: product.id,
    brand: { "@type": "Brand", name: "Grand Women's Collections" },
    offers: {
      "@type": "Offer",
      url: `${SITE_BASE}/shop/${product.slug}`,
      priceCurrency: "INR",
      price: product.price,
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      <SiteHeader />
      <main className="min-h-screen bg-[#f7f4ed] pt-28 text-[#171310] dark:bg-[#171310] dark:text-[#f7f4ed]">
        <div className="mx-auto max-w-[1480px] px-5 pb-[clamp(6rem,10vw,10rem)] md:px-8 xl:px-10">
          <nav className="mb-8 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#716b63] dark:text-[#eee9de]/50">
            <Link href="/">Home</Link>
            <span>/</span>
            <Link href="/shop">Collection</Link>
            <span>/</span>
            <span className="text-[#171310] dark:text-[#f7f4ed]">{product.title}</span>
          </nav>
          <div className="grid gap-10 lg:grid-cols-[1.12fr_0.88fr] xl:gap-20">
            <div className="grid gap-4 sm:grid-cols-2">
              {product.images.length > 0 ? (
                product.images.map((image, index) => (
                  <figure
                    key={`${image.url}-${index}`}
                    className={`relative overflow-hidden rounded-[20px] bg-[#eee9de] dark:bg-[#241b16] ${index === 0 ? "aspect-[4/5] sm:col-span-2" : "aspect-[3/4]"}`}
                  >
                    <Image
                      src={image.url}
                      alt={image.alt}
                      fill
                      priority={index === 0}
                      className="object-cover"
                      sizes="(max-width:1024px) 94vw, 58vw"
                    />
                    <figcaption className="sr-only">{image.alt}</figcaption>
                  </figure>
                ))
              ) : (
                <div className="relative aspect-[4/5] overflow-hidden rounded-[20px] sm:col-span-2">
                  <EditorialPlaceholder label={product.title} sublabel="Image coming soon" />
                </div>
              )}
            </div>

            <aside className="lg:sticky lg:top-28 lg:self-start">
              <InlineProductEditButton product={product} />
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#9b722f]">
                {(product.collection || product.category || "Boutique piece").replaceAll("-", " ")}
              </p>
              <h1 className="mt-4 font-serif text-[clamp(3rem,5vw,5.25rem)] font-light leading-[0.9] tracking-[-0.04em]">
                {product.title}
              </h1>
              <p className="mt-4 text-base leading-7 text-[#5b5248] dark:text-[#eee9de]/65">
                {product.subtitle}
              </p>
              <div className="mt-6 flex items-center gap-3">
                <div className="flex gap-0.5" aria-label={`${product.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      className={`h-3.5 w-3.5 ${index < Math.floor(product.rating) ? "fill-[#b98a3d] text-[#b98a3d]" : "text-[#716b63]/25"}`}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium text-[#716b63] lining-nums tabular-nums dark:text-[#eee9de]/55">
                  {product.rating} · {product.reviewCount} reviews
                </span>
              </div>
              <div className="mt-7 flex flex-wrap items-baseline gap-3 border-b border-[#281e16]/12 pb-7 dark:border-white/12">
                <p className="text-xl font-semibold lining-nums tabular-nums">{formatCurrency(product.price)}</p>
                {product.compareAtPrice && (
                  <>
                    <p className="text-sm text-[#716b63] line-through lining-nums tabular-nums">
                      {formatCurrency(product.compareAtPrice)}
                    </p>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9b722f]">
                      Save {discount}%
                    </span>
                  </>
                )}
              </div>
              <p className="my-7 text-[15px] leading-7 text-[#5b5248] dark:text-[#eee9de]/65">
                {product.description}
              </p>
              <AddToCartButton product={product} />
              <div className="mt-8 grid gap-3 border-y border-[#281e16]/12 py-6 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 dark:border-white/12">
                <Trust icon={<Truck />} title="Insured delivery" copy="Pan-India dispatch" />
                <Trust icon={<RotateCcw />} title="Considered returns" copy="7-day request window" />
                <Trust icon={<ShieldCheck />} title="Authentic craft" copy="Quality verified" />
              </div>
              <div className="divide-y divide-[#281e16]/12 dark:divide-white/12">
                <ProductDisclosure title="The story">
                  <p>{product.description}</p>
                </ProductDisclosure>
                <ProductDisclosure title="Craft & details">
                  <ul>
                    {product.specifications.map((item) => (
                      <li key={item}>— {item}</li>
                    ))}
                  </ul>
                </ProductDisclosure>
                <ProductDisclosure title="Care">
                  <p>
                    Store folded in breathable cotton. Keep away from moisture and perfume. Specialist dry clean where recommended.
                  </p>
                </ProductDisclosure>
              </div>
              <p className={`mt-6 text-[10px] font-semibold uppercase tracking-[0.16em] ${product.stock <= 5 ? "text-rose-700" : "text-[#716b63] dark:text-[#eee9de]/50"}`}>
                {product.stock <= 5 ? `Only ${product.stock} pieces remain` : `${product.stock} pieces available`}
              </p>
            </aside>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mx-auto max-w-[1480px] px-5 py-20 md:px-8 xl:px-10">
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#9b722f]">Continue the story</p>
            <h2 className="mt-4 font-serif text-[clamp(2.8rem,5vw,4.8rem)] font-light leading-none tracking-[-0.04em]">
              You may also cherish.
            </h2>
            <div className="mt-10 grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-x-6">
              {related.map((item, index) => (
                <ProductCard key={item.id} product={item} index={index} />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Trust({ icon, title, copy }: { icon: React.ReactElement; title: string; copy: string }) {
  return (
    <div className="flex items-center gap-3 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:stroke-[1.5] [&_svg]:text-[#b98a3d]">
      <span>{icon}</span>
      <div>
        <p className="text-[11px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[10px] text-[#716b63] dark:text-[#eee9de]/50">{copy}</p>
      </div>
    </div>
  );
}

function ProductDisclosure({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group py-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[10px] font-semibold uppercase tracking-[0.2em]">
        <span>{title}</span>
        <ChevronDown className="h-4 w-4 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="max-w-lg pb-2 pt-3 text-sm leading-7 text-[#5b5248] dark:text-[#eee9de]/60">
        {children}
      </div>
    </details>
  );
}

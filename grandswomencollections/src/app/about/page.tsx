import Image from "next/image";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { EditorialPlaceholder } from "@/components/site/editorial-placeholder";
import { readStorefrontConfig } from "@/lib/server/storefront-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Our Story",
  description:
    "Discover the heritage, craftsmanship, and South Indian textile philosophy behind Grand Women's Collections.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const storefront = await readStorefrontConfig();
  const s = storefront.brandStory;
  const craftImage = storefront.craftItems[0]?.image || "";

  return (
    <>
      <SiteHeader />
      <main className="bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <section className="mx-auto max-w-[1380px] px-5 pt-10 md:px-8 xl:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
            The house of Grand
          </p>
          <h1 className="mt-4 max-w-[13ch] font-serif text-[clamp(3.2rem,7vw,6.8rem)] font-light leading-[0.88] tracking-[-0.04em]">
            A living archive of South Indian beauty.
          </h1>
          <div className="relative mt-14 aspect-[16/8] overflow-hidden rounded-[24px] bg-[#241b16]">
            {s.image ? (
              <Image
                src={s.image}
                alt="Grand Women’s Collections editorial"
                fill
                priority
                className="object-cover object-top"
                sizes="94vw"
              />
            ) : (
              <EditorialPlaceholder label="House Editorial Banner" sublabel="Set image in Admin → Storefront" />
            )}
          </div>
        </section>

        <section className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 md:grid-cols-[0.65fr_1.35fr] md:px-8 md:py-28">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9b722f] dark:text-[#e2c282]">
            Our beginning
          </p>
          <div>
            <h2 className="font-serif text-[clamp(2.6rem,5.5vw,5rem)] font-light leading-[0.94] tracking-[-0.035em]">
              Luxury is time, skill, and <em className="font-normal text-[#8e6727] dark:text-[#e2c282]">human touch.</em>
            </h2>
            <div className="mt-8 grid gap-6 text-base leading-8 text-[#5b5248] md:grid-cols-2 dark:text-[#eee9de]/65">
              <p>
                Grand began with a belief that India&apos;s most extraordinary crafts deserve a modern frame—not reinvention for novelty, but a thoughtful continuation.
              </p>
              <p>
                We work close to source, selecting pieces for the quality of their silk, the integrity of their making, and the way they make a woman feel.
              </p>
            </div>
          </div>
        </section>

        <section id="craft" className="bg-[#1e1611] py-20 text-[#f7f4ed] md:py-28">
          <div className="mx-auto max-w-[1380px] px-5 md:px-8 xl:px-10">
            <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-[#2a2019]">
                {craftImage ? (
                  <Image src={craftImage} alt="Kanchipuram silk craftsmanship" fill className="object-cover" sizes="50vw" />
                ) : (
                  <EditorialPlaceholder tone="dark" label="Craftsmanship Feature" sublabel="Set in Admin → Storefront" />
                )}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#e5c27a]">Craftsmanship</p>
                <h2 className="mt-5 font-serif text-[clamp(2.6rem,5vw,4.8rem)] font-light leading-[0.94] tracking-[-0.035em]">
                  Thread by thread, <em className="font-normal text-[#e5c27a]">memory takes form.</em>
                </h2>
                <p className="mt-7 max-w-xl text-base leading-8 text-[#eee9de]/70">
                  Our collection honours generational knowledge—from Kanchipuram looms and zari work to temple forms translated by contemporary hands.
                </p>
                <div className="mt-10 grid grid-cols-3 border-t border-white/12 pt-7">
                  {s.stats.map((stat) => (
                    <div key={stat.label}>
                      <p className="font-serif text-3xl text-[#e5c27a] lining-nums tabular-nums md:text-4xl">
                        {stat.value}
                      </p>
                      <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#eee9de]/55">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="px-5 py-24 text-center md:py-32">
          <p className="mx-auto max-w-[900px] font-serif text-[clamp(2.8rem,6.5vw,5.8rem)] font-light leading-[0.92] tracking-[-0.04em]">
            Made for today.<br /><em className="font-normal text-[#8e6727] dark:text-[#e2c282]">Kept for tomorrow.</em>
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

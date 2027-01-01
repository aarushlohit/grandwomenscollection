import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const groups = [
  { title: "Shop", links: [["/collections", "Collections"], ["/category/sarees", "Sarees"], ["/category/wedding", "Lehengas"], ["/category/jewelry", "Jewellery"]] },
  { title: "About", links: [["/about", "Our Story"], ["/about#craft", "Craftsmanship"], ["/collections", "Journal"]] },
  { title: "Help", links: [["/track", "Track Order"], ["/contact", "Contact"], ["/shipping", "Shipping"], ["/returns", "Returns"], ["/faq", "FAQ"]] },
  { title: "Social", links: [["https://www.instagram.com/grand_womens_collections/", "Instagram"], ["https://www.youtube.com/@1minutesarees", "YouTube"]] }
] as const;

export function SiteFooter() {
  return (
    <footer className="bg-[#1e1611] text-[#f7f4ed]">
      <div className="mx-auto max-w-[1380px] px-5 pb-10 pt-16 md:px-8 md:pt-24 xl:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1.9fr] lg:gap-16">
          <div>
            <Link href="/" className="inline-flex min-h-12 items-center font-serif text-[clamp(3rem,6vw,5.25rem)] font-light leading-none tracking-[0.16em]">
              GRAND
            </Link>
            <p className="mt-5 max-w-sm text-sm leading-7 text-[#eee9de]/68">
              South Indian craft, curated with a modern eye. Pieces for celebration, memory, and legacy.
            </p>
            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#e5c27a]">
              Pondicherry · India
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
            {groups.map((group) => (
              <div key={group.title}>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e5c27a]">
                  {group.title}
                </h3>
                <ul className="mt-5 space-y-1">
                  {group.links.map(([href, label]) => (
                    <li key={label}>
                      {href.startsWith("http") ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex min-h-10 items-center gap-1.5 text-sm text-[#eee9de]/72 transition-colors duration-150 hover:text-[#f7f4ed]"
                        >
                          {label}
                          <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-80" />
                        </a>
                      ) : (
                        <Link
                          href={href}
                          className="group flex min-h-10 items-center gap-1.5 text-sm text-[#eee9de]/72 transition-colors duration-150 hover:text-[#f7f4ed]"
                        >
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pb-20 pt-7 text-[11px] font-medium uppercase tracking-[0.16em] text-[#eee9de]/60 sm:flex-row sm:items-center sm:justify-between sm:pb-0 sm:pr-44 md:mt-20">
          <p suppressHydrationWarning>© {new Date().getFullYear()} Grand Women&apos;s Collections</p>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-[#f7f4ed]">Privacy</Link>
            <Link href="/terms" className="hover:text-[#f7f4ed]">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

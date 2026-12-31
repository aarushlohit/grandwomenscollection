import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { serializeJsonLd } from "@/lib/server/security";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description:
    "Answers about sizing, WhatsApp ordering, insured Pan-India shipping, returns, authenticity, and bridal consultations at Grand Women's Collections.",
  alternates: { canonical: "/faq" },
};

const faqs = [
  {
    q: "How do I place an order?",
    a: "Add your chosen pieces to your bag and click Order on WhatsApp (or enter your delivery details at checkout first). Your pre-filled order message opens in WhatsApp so our boutique team can confirm availability and share UPI or COD payment details directly.",
  },
  {
    q: "How do I find my size?",
    a: "Each product page includes measurements and drape guidance. For personalized sizing assistance, message our boutique team via WhatsApp or the Contact page.",
  },
  {
    q: "What is your return policy?",
    a: "We offer a 7-day return request window for unworn items with original tags attached. Customized and sale items are final sale. Visit our Returns page for full details.",
  },
  {
    q: "How long does shipping take?",
    a: "Standard insured delivery takes 5–7 business days across India. Shipping is complimentary on orders above ₹15,000.",
  },
  {
    q: "Can I get personal styling advice?",
    a: "Yes! Reach out via WhatsApp or book a bridal and occasion consultation through our Contact page.",
  },
  {
    q: "Are the products authentic?",
    a: "Every silk saree and jewellery piece is curated close to source and quality-verified before insured dispatch.",
  },
  {
    q: "Do you offer gift wrapping?",
    a: "Yes, every order arrives in signature boutique packaging. Mention a gift note in your WhatsApp order message.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.a,
    },
  })),
};

export default function FAQPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
      />
      <SiteHeader />
      <main className="pt-20">
        <section className="relative overflow-hidden bg-ink py-20 dark:bg-[#0a0a0a]">
          <div className="container relative z-10 py-12 text-center">
            <p className="text-[11px] uppercase tracking-[0.4em] text-gold">Help</p>
            <h1 className="mt-4 font-serif text-editorial text-cream">FAQ</h1>
          </div>
        </section>

        <section className="container py-16">
          <div className="mx-auto max-w-3xl space-y-4">
            {faqs.map((faq) => (
              <details
                key={faq.q}
                className="group rounded-2xl border border-ink/10 bg-[#f8f5ef] dark:border-cream/10 dark:bg-cream/5"
              >
                <summary className="flex cursor-pointer items-center justify-between p-6 text-ink dark:text-cream">
                  <span className="pr-4 font-serif text-lg">{faq.q}</span>
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-ink/5 text-ink/50 transition-transform group-open:rotate-45 dark:bg-cream/10 dark:text-cream/60">
                    +
                  </span>
                </summary>
                <div className="px-6 pb-6 text-[15px] leading-7 text-[#5b5248] dark:text-cream/70">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

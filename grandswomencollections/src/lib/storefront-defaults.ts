import type { StorefrontConfig } from "@/types";

/**
 * Default storefront layout with intentional empty image placeholders (`image: ""`)
 * and zero pre-populated products or collections. Owners configure every image,
 * copy block, and collection dynamically inside the Admin Panel.
 */
export const DEFAULT_STOREFRONT_CONFIG: StorefrontConfig = {
  brandStory: {
    eyebrow: "The Grand Women's Story",
    heading: "Where heritage meets",
    emphasis: "modernity.",
    body: "Every piece is a conversation between South Indian craft and a modern woman's life. Woven slowly. Chosen thoughtfully. Made to live beyond a season.",
    image: "",
    badgeValue: "100+",
    badgeLabel: "Years of zari heritage",
    stats: [
      { value: "250+", label: "Master weavers" },
      { value: "Kanchi", label: "Direct origin" },
      { value: "100%", label: "Pure silk" },
    ],
  },
  bridalEdit: {
    eyebrow: "The Bridal Edit",
    heading: "Pieces made for the moments",
    emphasis: "you'll remember.",
    copy: "Heirloom lehengas, bridal Kanchipurams, and temple jewellery curated for every ceremony.",
    image: "",
    ctaLabel: "Discover the edit",
    href: "/collections",
  },
  houseCollections: [
    {
      id: "hc-1",
      title: "Kanchipuram Silks",
      note: "Handwoven brilliance",
      copy: "Pure mulberry drapes finished with classic temple zari borders.",
      image: "",
      href: "/shop",
    },
    {
      id: "hc-2",
      title: "Temple Jewellery",
      note: "Sculpted in tradition",
      copy: "Antique gold-toned pieces crafted to pair with heirloom weaves.",
      image: "",
      href: "/shop",
    },
    {
      id: "hc-3",
      title: "Festive Lehengas",
      note: "Ceremony, reimagined",
      copy: "Statement silhouettes designed for sangeets, receptions, and vows.",
      image: "",
      href: "/shop",
    },
  ],
  legacyCategories: [
    {
      id: "lg-1",
      title: "Bridal Occasions",
      note: "The grand entrance",
      image: "",
      href: "/shop",
    },
    {
      id: "lg-2",
      title: "Kanchipuram Sarees",
      note: "Woven in Kanchi",
      image: "",
      href: "/shop",
    },
    {
      id: "lg-3",
      title: "Festive Lehengas",
      note: "Colour in motion",
      image: "",
      href: "/shop",
    },
    {
      id: "lg-4",
      title: "Temple Jewellery",
      note: "Future heirlooms",
      image: "",
      href: "/shop",
    },
  ],
  craftItems: [
    {
      id: "cr-1",
      tag: "01 · Silk",
      title: "Mulberry & pure zari",
      copy: "Richly twisted silk threads woven slowly for weight, sheen, and drape.",
      image: "",
    },
    {
      id: "cr-2",
      tag: "02 · Metal",
      title: "Antique temple detailing",
      copy: "Intricate nakshi-inspired finishes shaped to complement silk palettes.",
      image: "",
    },
    {
      id: "cr-3",
      tag: "03 · Drape",
      title: "Balanced bridal finishing",
      copy: "Inspected, pressed, and presented ready to become a lasting heirloom.",
      image: "",
    },
  ],
  occasions: [
    { id: "oc-1", title: "Bridal", note: "Ceremony edits", image: "", href: "/shop" },
    { id: "oc-2", title: "Festive", note: "Pujas & gatherings", image: "", href: "/shop" },
    { id: "oc-3", title: "Wedding Guest", note: "Reception drapes", image: "", href: "/shop" },
    { id: "oc-4", title: "Occasionwear", note: "Evening statements", image: "", href: "/shop" },
    { id: "oc-5", title: "Jewellery", note: "Finishing touches", image: "", href: "/shop" },
  ],
  philosophy: {
    eyebrow: "Our philosophy",
    quote: "Tradition should not",
    emphasis: "stand still.",
    subtitle: "We preserve what matters, and reinterpret it for today.",
  },
  collections: [],
  festivalMode: "auto",
};

import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CategoriesClient } from "@/components/site/categories-client";
import { readCatalog } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Categories",
  description: "Explore silk sarees, lehengas, occasionwear, and heritage jewellery categories.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const { categories, products } = await readCatalog();
  const coverMap: Record<string, string> = {};
  for (const product of products) {
    if (product.status === "draft") continue;
    const url = product.images[0]?.url;
    if (url && !coverMap[product.category]) {
      coverMap[product.category] = url;
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-[80svh] bg-[#f6f1e8] pt-28 text-[#171310] dark:bg-[#14100d] dark:text-[#f7f4ed]">
        <CategoriesClient initialCategories={categories} initialCoverMap={coverMap} />
      </main>
      <SiteFooter />
    </>
  );
}

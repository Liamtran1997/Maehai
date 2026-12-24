import type { ProductDetail } from "../lib/api";
import { to, type Lang } from "../i18n";
import { SITE } from "../i18n/meta";
import { ui } from "../i18n/ui";

/** The product in the words of schema.org, so search results can show its price and whether there is any. */
export function ProductData({ lang, product: p }: { lang: Lang; product: ProductDetail }) {
  const data = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description || p.subtitle || undefined,
    image: p.images.map((i) => i.url), category: p.category.name, brand: { "@type": "Brand", name: ui(lang).shopName },
    offers: p.variants.map((v) => ({
      "@type": "Offer", name: v.label, sku: v.sku, price: (v.price_satang / 100).toFixed(2), priceCurrency: "THB",
      availability: `https://schema.org/${v.available === 0 ? "OutOfStock" : "InStock"}`, ...(SITE && { url: SITE + to(lang, `/products/${p.slug}`) }),
    })),
  };
  // "<" is written as an escape, so nothing in a product's text can end this script early.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

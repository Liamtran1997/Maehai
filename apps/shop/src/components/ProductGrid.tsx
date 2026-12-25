import { discountText } from "@maehai/api-client";
import { ProductCard } from "@maehai/ui";
import { to, type Lang } from "../i18n";
import { ui } from "../i18n/ui";
import { toBands, type Product } from "../lib/api";
import { QuickAdd } from "./QuickAdd";

export function ProductGrid({ lang, products, headingLevel, eagerCount = 0 }: { lang: Lang; products: Product[]; headingLevel?: 2 | 3; eagerCount?: number }) {
  const t = ui(lang);
  return (
    <div className="pgrid">
      {products.map((p, i) => (
        <ProductCard
          key={p.slug}
          name={p.name}
          subtitle={p.subtitle || undefined}
          priceSatang={p.price_from_satang}
          priceVaries={p.price_varies}
          action={p.only_size && p.in_stock ? <QuickAdd product={{ slug: p.slug, name: p.name, thumb_url: p.thumb_url, image_url: p.image_url }} size={p.only_size} /> : undefined}
          originalPriceSatang={p.original_price_from_satang}
          promotionLabel={p.discount && discountText(p.discount, lang)}
          badge={p.in_stock === false ? { label: t.soldOut, tone: "red" } : t.badge[p.badge] ? { label: t.badge[p.badge] } : undefined}
          bands={toBands(p.bands)}
          bandDots={p.bands}
          imageSrc={p.image_url ?? undefined}
          thumbSrc={p.thumb_url ?? undefined}
          href={to(lang, `/products/${p.slug}`)}
          labels={p.only_size ? { ...t.card, choose: t.card.view } : t.card}
          headingLevel={headingLevel}
          eager={i < eagerCount}
        />
      ))}
    </div>
  );
}

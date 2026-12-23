import { ShopHeader } from "../../../components/ShopHeader";
import { ProductGrid } from "../../../components/ProductGrid";
import { TrackOnMount } from "../../../components/Analytics";
import { getCategories, getProducts } from "../../../lib/api";
import { to, type Lang } from "../../../i18n";
import { pageMeta } from "../../../i18n/meta";
import { pages } from "../../../i18n/pages";
import { ui } from "../../../i18n/ui";

export async function generateMetadata({ params }: { params: Promise<{ lang: Lang }> }) {
  const { lang } = await params;
  return pageMeta(lang, "/products", pages(lang).catalog.title);
}

// Prices, stock and the search are read for every visit.
export const dynamic = "force-dynamic";

const chip = { display: "inline-flex", alignItems: "center" } as const;

export default async function Catalog({ params, searchParams }: { params: Promise<{ lang: Lang }>; searchParams: Promise<{ category?: string; q?: string }> }) {
  const { lang } = await params;
  const { category, q } = await searchParams;
  const t = pages(lang).catalog;
  const u = ui(lang);
  const [categories, products] = await Promise.all([getCategories(lang), getProducts(lang, { category, q })]);

  return (
    <>
      <ShopHeader lang={lang} categories={categories} />
      {q && <TrackOnMount key={`${q}-${products.length}`} kind="search" data={{ name: q.slice(0, 40), value: products.length }} />}
      <section className="sec sec--tight catalog-head" style={{ paddingTop: 24 }}>
        <h1 style={{ font: "500 32px/1.4 var(--font-display)" }}>{t.title}</h1>
        <form className="searchbox" action={to(lang, "/products")} role="search">
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <label className="mh-label" htmlFor="q" style={{ position: "absolute", left: -9999 }}>{u.searchProducts}</label>
          <input className="mh-input" id="q" name="q" defaultValue={q} placeholder={u.searchHint} />
          {category && <input type="hidden" name="category" value={category} />}
        </form>
        <div className="scroll-x" role="group" aria-label={t.types}>
          <a className="mh-chip btn-link" style={chip} href={to(lang, "/products")} aria-current={!category ? "true" : undefined}>{t.all}</a>
          {categories.map((c) => (
            <a key={c.slug} className="mh-chip btn-link" style={chip} href={to(lang, `/products?category=${c.slug}`)} aria-current={category === c.slug ? "true" : undefined}>{c.name}</a>
          ))}
        </div>
        <p className="sm ink-muted">{t.count(products.length)}</p>
      </section>
      <section className="sec" style={{ paddingTop: 0 }}>
        {products.length === 0 ? (
          <p className="ink-muted">{t.none}</p>
        ) : (
          <ProductGrid lang={lang} products={products} headingLevel={2} eagerCount={4} />
        )}
      </section>
    </>
  );
}

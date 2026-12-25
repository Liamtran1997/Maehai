import { discountText } from "@maehai/api-client";
import { formatDate } from "@maehai/ui";
import { Gallery } from "../../../../components/Gallery";
import { AddToCart } from "../../../../components/AddToCart";
import { notFound } from "next/navigation";
import { ShopHeader } from "../../../../components/ShopHeader";
import { ProductData } from "../../../../components/ProductData";
import { ProductGrid } from "../../../../components/ProductGrid";
import { TrackOnMount } from "../../../../components/Analytics";
import { getCategories, getProduct, getProducts, toBands } from "../../../../lib/api";
import { to, type Lang } from "../../../../i18n";
import { pageMeta } from "../../../../i18n/meta";
import { pages } from "../../../../i18n/pages";
import { ui } from "../../../../i18n/ui";

// Prices and stock are read for every visit.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ lang: Lang; slug: string }> }) {
  const { lang, slug } = await params;
  const p = await getProduct(lang, slug);
  return p ? pageMeta(lang, `/products/${p.slug}`, p.name, { description: p.description || p.subtitle, images: p.images.map((i) => i.url) }) : { title: pages(lang).product.notFound };
}

export default async function ProductPage({ params }: { params: Promise<{ lang: Lang; slug: string }> }) {
  const { lang, slug } = await params;
  const p = await getProduct(lang, slug);
  if (!p) notFound();
  const t = pages(lang).product;
  const u = ui(lang);
  const badge = p.in_stock === false ? u.soldOut : u.badge[p.badge];
  const [categories, inCategory] = await Promise.all([getCategories(lang), getProducts(lang, { category: p.category.slug })]);
  const related = inCategory.filter((x) => x.slug !== p.slug).slice(0, 4);
  const ico = (d: string) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
  const chev = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;
  const info = [
    p.description && { title: t.description, body: p.description },
    p.ingredients && { title: t.ingredients, body: p.ingredients },
    p.storage_note && { title: t.storage, body: p.storage_note },
    p.fda_number && { title: t.fda, body: p.fda_number, num: true },
  ].filter((x): x is { title: string; body: string; num?: boolean } => !!x);

  return (
    <>
      <ShopHeader lang={lang} categories={categories} />
      <ProductData lang={lang} product={p} />
      <TrackOnMount kind="product_view" data={{ slug: p.slug }} />
      <div className="pdp">
        <nav className="crumbs" aria-label={t.crumbs}>
          <a href={to(lang, "/")}>{u.home}</a> › <a href={to(lang, `/products?category=${p.category.slug}`)}>{p.category.name}</a> › <span aria-current="page">{p.name}</span>
        </nav>
        {/* A box of its own: the photo follows the scroll and has to stop where the product ends. */}
        <div className="pdp-top">
          <div className="pdp-gallery">
            <Gallery images={p.images} name={p.name} bands={toBands(p.bands)} badge={badge} />
          </div>
          <div className="pdp-info">
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {p.bands.length > 0 && (
                <span className="bandtag">
                  {p.bands.map((b) => <span key={b} className="bandmark"><i className={`c-${b}`} /></span>)}
                  {p.subtitle || t.bands}
                </span>
              )}
              <h1>{p.name}</h1>
              {p.subtitle && p.bands.length === 0 && <p className="ink-muted">{p.subtitle}</p>}
            </div>

            {p.promotion && (
              <div className="notice notice--warn" role="note">
                <p><b>{discountText(p.promotion.discount, lang)}</b> · {p.promotion.name}{p.promotion.ends_at && t.until(formatDate(p.promotion.ends_at, lang))}</p>
              </div>
            )}
            <AddToCart slug={p.slug} productName={p.name} variants={p.variants} imageUrl={p.images[0]?.url ?? null} />

            <ul className="promise">
              <li>{ico("M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2")}<div><b>{t.promise[0].title}</b><span>{t.promise[0].body}</span></div></li>
              <li>{ico("M3 7h11v9H3zM14 10h4l3 3v3h-7")}<div><b>{t.promise[1].title}</b><span>{t.promise[1].body}</span></div></li>
              <li>{ico("M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4")}<div><b>{t.promise[2].title}</b><span>{t.promise[2].body}</span></div></li>
            </ul>

            {info.length > 0 && (
              <div className="accordion">
                {info.map((x, i) => (
                  <details key={x.title} open={i === 0}>
                    <summary>{x.title}{chev}</summary>
                    <p className={`acc-body${x.num ? " num" : ""}`}>{x.body}</p>
                  </details>
                ))}
              </div>
            )}
          </div>
        </div>
        {related.length > 0 && (
          <section className="pdp-rel" aria-labelledby="related">
            <h2 id="related">{t.related(p.category.name)}</h2>
            <ProductGrid lang={lang} products={related} />
          </section>
        )}
      </div>
    </>
  );
}

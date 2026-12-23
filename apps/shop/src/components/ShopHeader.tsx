import { BrandLogo } from "@maehai/ui";
import { to, type Lang } from "../i18n";
import { ui } from "../i18n/ui";
import { CartLink } from "./CartLink";
import { LangSwitch } from "./LangSwitch";

type NavCategory = { slug: string; name: string };

// Used by pages that run in the browser (cart, checkout, track) and so cannot load categories themselves.
const defaultNav = (lang: Lang): NavCategory[] => Object.entries(ui(lang).nav).map(([slug, name]) => ({ slug, name }));

/** The shop header. Server pages pass their categories in; it must stay a plain component because client pages render it too,
 * so the language comes in as a prop. */
export function ShopHeader({ lang, categories = defaultNav(lang) }: { lang: Lang; categories?: NavCategory[] }) {
  const t = ui(lang);
  return (
    <header className="m-hdr">
      <a className="brand" href={to(lang, "/")} aria-label={t.homeLink}>
        <BrandLogo height={40} alt={t.logoAlt} />
      </a>
      <nav className="hdr-nav" aria-label={t.categories}>
        <a href={to(lang, "/products")}>{t.allProducts}</a>
        {categories.slice(0, 4).map((c, i) => <a key={c.slug} className={i >= 2 ? "hdr-extra" : undefined} href={to(lang, `/products?category=${c.slug}`)}>{c.name}</a>)}
        <a href={to(lang, "/#branches")}>{t.branches}</a>
      </nav>
      <form className="hdr-search" action={to(lang, "/products")} role="search">
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
        <label htmlFor="hdr-q" style={{ position: "absolute", left: -9999 }}>{t.searchProducts}</label>
        <input id="hdr-q" name="q" type="search" placeholder={t.searchHint} />
      </form>
      <LangSwitch lang={lang} />
      <a className="icon-btn icon-btn--search" href={to(lang, "/products")} aria-label={t.searchProducts}>
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
      </a>
      <a className="icon-btn" href={to(lang, "/track")} aria-label={t.trackOrder}>
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" /></svg>
        <span className="lbl" aria-hidden="true">{t.track}</span>
      </a>
      <CartLink />
    </header>
  );
}

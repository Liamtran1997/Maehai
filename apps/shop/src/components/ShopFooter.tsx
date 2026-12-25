import { to, type Lang } from "../i18n";
import { ui } from "../i18n/ui";
import { LINE_ADD_URL, LINE_OA_ID, SHOP_PHONES } from "../lib/site";

export function ShopFooter({ lang }: { lang: Lang }) {
  const t = ui(lang);
  return (
    <footer className="footer">
      <div className="footer-in">
        <div className="footer-col">
          <p className="footer-brand">{t.shopName}</p>
          <p className="sm muted">{t.shopTagline}</p>
        </div>
        <nav className="footer-col" aria-label={t.products}>
          <h2>{t.products}</h2>
          <a href={to(lang, "/products?category=moo-yo")}>{t.nav["moo-yo"]}</a>
          <a href={to(lang, "/products?category=naem")}>{t.nav.naem}</a>
          <a href={to(lang, "/products")}>{t.allProducts}</a>
        </nav>
        <nav className="footer-col" aria-label={t.footer.help}>
          <h2>{t.footer.help}</h2>
          <a href={to(lang, "/track")}>{t.trackOrder}</a>
          <a href={to(lang, "/terms")}>{t.terms}</a>
          <a href={to(lang, "/privacy")}>{t.privacy}</a>
        </nav>
        <div className="footer-col">
          <h2>{t.footer.contact}</h2>
          <p>LINE {LINE_OA_ID}</p>
          <p className="footer-tel num">{SHOP_PHONES.map((n) => <a key={n} href={`tel:${n.replace(/\D/g, "")}`}>{n}</a>)}</p>
          <a className="mh-btn line-btn btn-link" href={LINE_ADD_URL} target="_blank" rel="noopener noreferrer">{t.footer.addLine}</a>
        </div>
      </div>
      <p className="footer-legal">{t.footer.legal}</p>
    </footer>
  );
}

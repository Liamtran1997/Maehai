"use client";
import { ShopHeader } from "../../components/ShopHeader";
import { to } from "../../i18n";
import { useLang } from "../../i18n/context";
import { ui } from "../../i18n/ui";

export default function NotFound() {
  const lang = useLang();
  const t = ui(lang);
  return (
    <>
      <ShopHeader lang={lang} />
      <section className="sec sec--narrow" style={{ textAlign: "center", paddingBlock: 72 }}>
        <h1 style={{ font: "500 28px/1.4 var(--font-display)" }}>{t.notFound.title}</h1>
        <p className="ink-muted">{t.notFound.body}</p>
        <div><a className="mh-btn mh-btn--primary btn-link" href={to(lang, "/products")}>{t.allProducts}</a></div>
      </section>
    </>
  );
}

import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { ConsentSettings } from "./Analytics";
import { ShopHeader } from "./ShopHeader";
import { to, type Lang } from "../i18n";
import { pages } from "../i18n/pages";
import { ui } from "../i18n/ui";

type SectionProps = { id: string; title: string; children: ReactNode };

/** Puts a visible marker on every [ระบุ ...] gap, so the owner can find what is still to be filled in. The wording is left as it is. */
function mark(node: ReactNode): ReactNode {
  if (typeof node === "string") {
    const parts = node.split(/(\[ระบุ[^\]]*\])/);
    return parts.length === 1 ? node : parts.map((p, i) => (i % 2 ? <mark key={i} className="legal-fill">{p}</mark> : p));
  }
  if (Array.isArray(node)) return node.map((n, i) => <Fragment key={i}>{mark(n)}</Fragment>);
  if (isValidElement(node)) {
    const el = node as ReactElement<{ children?: ReactNode }>;
    return el.props.children === undefined ? el : cloneElement(el, undefined, mark(el.props.children));
  }
  return node;
}

/** One numbered part of a policy, in Thai: the only version that has been written. The page's table of contents is built from these. */
export function LegalSection({ id, title, children }: SectionProps) {
  return (
    <section id={id} className="legal-sec" lang="th" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`}>{title}</h2>
      {mark(children)}
    </section>
  );
}

const PAGES = ["terms", "privacy"] as const;

/** Layout for policy pages. Text marked [ระบุ] must be completed by the shop owner. */
export function LegalPage({ lang, title, updated, current, children }: { lang: Lang; title: string; updated: string; current: "terms" | "privacy"; children: ReactNode }) {
  const t = pages(lang).legal;
  const parts = Children.toArray(children);
  const sections = parts.filter((c): c is ReactElement<SectionProps> => isValidElement(c) && c.type === LegalSection);
  const toc = sections.map((s) => ({ id: s.props.id, title: s.props.title }));
  return (
    <>
      <ShopHeader lang={lang} />
      <div className="legal">
        <aside className="legal-side">
          <nav className="legal-tabs" aria-label={t.tabs}>
            {PAGES.map((p) => <a key={p} href={to(lang, `/${p}`)} aria-current={p === current ? "page" : undefined}>{ui(lang)[p]}</a>)}
          </nav>
          {toc.length > 0 && (
            <>
              <nav className="legal-toc" aria-label={t.toc}>
                <p className="legal-toc__t">{t.toc}</p>
                <ol lang="th">{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.title}</a></li>)}</ol>
              </nav>
              <details className="legal-toc-m">
                <summary>{t.toc}</summary>
                <ol lang="th">{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.title}</a></li>)}</ol>
              </details>
            </>
          )}
        </aside>
        <article className="legal-body">
          {t.thaiOnly && <div className="notice notice--info" role="note"><p>{t.thaiOnly}</p></div>}
          <div className="notice notice--warn" role="note">
            <p>{t.draftBefore} <mark className="legal-fill">[ระบุ]</mark> {t.draftAfter}</p>
          </div>
          <header className="legal-head">
            <h1>{title}</h1>
            <p className="xs ink-muted">{t.updated} <span lang="th">{mark(updated)}</span></p>
          </header>
          {parts.map((c, i) => (isValidElement(c) && c.type === LegalSection ? <Fragment key={i}>{c}</Fragment> : <div key={i} lang="th">{mark(c)}</div>))}
          {current === "privacy" && <ConsentSettings />}
          <aside className="legal-help">
            <p className="bold">{t.ask}</p>
            <p className="sm">{t.askLine} <b>@maehai</b> {t.askPhone} <span className="num">081-878-5474</span></p>
          </aside>
        </article>
      </div>
    </>
  );
}

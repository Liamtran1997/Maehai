import { buttonClass, formatTHB } from "@maehai/ui";
import { ShopHeader } from "../../components/ShopHeader";
import { ProductGrid } from "../../components/ProductGrid";
import { getCampaign, getCategories, getProducts } from "../../lib/api";
import { CampaignBar } from "../../components/CampaignBar";
import { CampaignHero } from "../../components/CampaignHero";
import { to, type Lang } from "../../i18n";
import { pageMeta } from "../../i18n/meta";
import { pages } from "../../i18n/pages";
import { ui } from "../../i18n/ui";

const FACT_ICONS = [
  "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4",
  "M5 21c0-9 5-14 14-16-1 9-6 14-14 16zM5 21l7-7",
  "M4 20V9l8-5 8 5v11M9 20v-6h6v6",
];

// Source: https://www.maehai.com (สาขาของเรา). Pins are the shop's own Google Maps places, checked on 12/10/2026.
// Same order as the branch texts in i18n/pages.ts.
const BRANCH_PLACES = [
  { tel: "081-878-5474 · 045-254-763", pin: "15.2284446,104.8538734" },
  { tel: "089-625-8200 · 045-841-677", pin: "15.2851257,104.7922758" },
  { tel: "096-572-6624 · 083-933-6668", pin: "15.1564154,104.7715263" },
];

// Needs the API at request time; do not prerender at build.
export const dynamic = "force-dynamic";

// The accent a theme uses when the campaign does not set its own. Default = the shop's green.
const THEME_ACCENT: Record<string, string> = { candle_festival: "#9a4a10", songkran: "#0b5d82", new_year: "#8a6d1d" };

/** A campaign hero is shown only when its media is there; otherwise the shop keeps its usual hero. */
function heroReady(c: { hero_kind: string; hero_image_url?: string | null; hero_video_url?: string | null }) {
  if (c.hero_kind === "video") return !!c.hero_video_url;
  return c.hero_kind !== "none" && !!c.hero_image_url;
}

const BAND_ORDER = ["yellow", "red", "green"];
const BAND_FILL: Record<string, string> = { yellow: "var(--band-yellow)", red: "var(--band-red)", green: "var(--band-green)" };

const icon = (d: string) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const SHIELD = "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4";
const PIN = "M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z";

const telHref = (tel: string) => `tel:${tel.split("·")[0].replace(/\D/g, "")}`;

export async function generateMetadata({ params }: { params: Promise<{ lang: Lang }> }) {
  return pageMeta((await params).lang, "/");
}

export default async function Home({ params, searchParams }: { params: Promise<{ lang: Lang }>; searchParams: Promise<{ preview?: string }> }) {
  const { lang } = await params;
  const { preview } = await searchParams;
  const t = pages(lang).home;
  const u = ui(lang);
  const [categories, featured, products, campaign] = await Promise.all([
    getCategories(lang), getProducts(lang, { featured: true }), getProducts(lang), getCampaign(lang, preview),
  ]);
  const popular = (featured.length ? featured : products).slice(0, 8);
  const accent = campaign ? campaign.accent_color || THEME_ACCENT[campaign.theme] || "" : "";
  const collection = campaign ? campaign.products.map((cp) => products.find((p) => p.slug === cp.slug)).filter((p): p is (typeof products)[number] => !!p) : [];

  // One photo and a product count per category, taken from the catalog itself.
  const catCards = categories.map((c) => {
    const inCat = products.filter((p) => p.category.slug === c.slug);
    const shown = inCat.find((p) => p.image_url);
    return { ...c, count: inCat.length, image: shown?.image_url ?? null, thumb: shown?.thumb_url ?? null };
  }).filter((c) => c.count > 0);

  // The rubber band guide: one หมูยอ per single band colour, so the page never claims a flavour the catalog lacks.
  const bandGuide = BAND_ORDER.map((color) => {
    const p = products.find((x) => x.category.slug === "moo-yo" && x.bands.length === 1 && x.bands[0] === color);
    return p ? { color, band: t.bandName[color], name: p.name, flavor: p.name.replace(/^หมูยอ|\s*moo yo\s*/i, ""), slug: p.slug, image: p.image_url, from: p.price_from_satang } : null;
  }).filter((g): g is NonNullable<typeof g> => !!g);
  const heroPhoto = popular.find((p) => p.image_url)?.image_url ?? null;

  return (
    <>
      {campaign?.bar_enabled && <CampaignBar label={u.notice} text={campaign.bar_text} url={to(lang, campaign.bar_url)} accent={accent || "var(--leaf)"} />}
      {campaign?.preview && <div role="status" className="campaign-preview">{t.preview}</div>}
      <div className="cutoff">
        <svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        <span><b>{u.cutoffBold}</b> {u.cutoffRest}<span className="cutoff-more"> · {t.everyDay}</span></span>
        <span className="cutoff-links"><a href="#branches">LINE @maehai</a><a className="num" href="tel:0818785474">081-878-5474</a></span>
      </div>
      <ShopHeader lang={lang} categories={categories} />

      {campaign && heroReady(campaign) ? (
        <CampaignHero
          title={campaign.hero_title || t.campaignTitle} subtitle={campaign.hero_subtitle}
          ctaLabel={campaign.hero_cta_label}
          ctaUrl={campaign.hero_cta_url ? (campaign.preview ? to(lang, campaign.hero_cta_url) : `${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/shop/campaign/${campaign.id}/go${lang === "en" ? "?lang=en" : ""}`) : ""}
          kind={campaign.hero_kind as "image" | "animation" | "video"}
          imageUrl={campaign.hero_image_url ?? null} posterUrl={campaign.hero_poster_url ?? null}
          videoUrl={campaign.hero_video_url ?? null} videoMobileUrl={campaign.hero_video_mobile_url ?? null}
          accent={accent || "var(--leaf)"}
        />
      ) : (
      <section className="hero" style={accent ? { background: accent } : undefined}>
        <div className="hero-in">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="bands" aria-hidden="true"><i className="c-yellow" /><i className="c-red" /><i className="c-green" /></span>
              {t.eyebrow}
            </p>
            <h1>{t.h1[0]}<span style={{ whiteSpace: "nowrap" }}>{t.h1[1]}</span>{t.h1[2]}</h1>
            <p className="hero-lead">{t.lead}</p>
            <div className="hero-actions">
              <a className={`${buttonClass("accent")} btn-link`} href={to(lang, "/products")}>{t.shop}</a>
              {bandGuide.length > 0 && <a className="mh-btn btn-ghost-light btn-link" href="#bands">{t.askBands}</a>}
            </div>
            <ul className="trust">
              <li>{icon(SHIELD)}{t.certified}</li>
              <li>{icon(PIN)}{t.branchCount(t.branches.length)}</li>
              <li><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /></svg>{t.promptpay}</li>
            </ul>
          </div>
          {heroPhoto && (
            <div className="hero-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroPhoto} alt={t.photoAlt} width={800} height={600} fetchPriority="high" />
              {bandGuide.length > 0 && (
                <div className="band-guide" aria-hidden="true">
                  <b>{t.guide}</b>
                  {bandGuide.map((g) => (
                    <div key={g.color}><span className="bandmark"><i className={`c-${g.color}`} /></span><b style={{ font: "600 14px/1.4 var(--font-sans)" }}>{g.band}</b><span className="k">{g.flavor}</span></div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      )}

      {collection.length > 0 && (
        <section className="sec" aria-labelledby="campaign-collection">
          <h2 id="campaign-collection">{campaign?.collection_title || t.gifts}</h2>
          <ProductGrid lang={lang} products={collection} />
        </section>
      )}

      {catCards.length > 0 && (
        <section className="sec" aria-labelledby="by-category" style={{ paddingBottom: 0 }}>
          <div className="sec-title"><h2 id="by-category">{t.byType}</h2><a href={to(lang, "/products")}>{t.seeAll(products.length)}</a></div>
          <div className="catgrid">
            {catCards.map((c) => (
              <a key={c.slug} className="cat" href={to(lang, `/products?category=${c.slug}`)}>
                <span className="cat__img">{c.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.image} alt="" width={800} height={600} loading="lazy" srcSet={c.thumb ? `${c.thumb} 400w, ${c.image} 800w` : undefined} sizes={c.thumb ? "(min-width: 900px) 25vw, 104px" : undefined} />}</span>
                <span className="cat__name">{c.name}</span>
                <span className="cat__count">{t.count(c.count)}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="sec" aria-labelledby="bestsellers">
        <div className="sec-title">
          <div><h2 id="bestsellers">{featured.length ? t.best : t.ours}</h2>{featured.length > 0 && <p className="sm">{t.bestSub}</p>}</div>
          <a href={to(lang, "/products")}>{t.all}</a>
        </div>
        <ProductGrid lang={lang} products={popular} />
      </section>

      {bandGuide.length > 0 && (
        <div className="band band--soft" id="bands">
          <section className="sec bandwrap" aria-labelledby="band-title">
            <div className="bandintro">
              <h2 id="band-title">{t.bandTitle}</h2>
              <p className="ink-muted">{t.bandBody}</p>
              <a className="mh-btn mh-btn--secondary btn-link" style={{ alignSelf: "flex-start" }} href={to(lang, "/products?category=moo-yo")}>{t.bandAll}</a>
            </div>
            <div className="bandgrid">
              {bandGuide.map((g) => (
                <a key={g.color} className="bandcard" href={to(lang, `/products/${g.slug}`)}>
                  <span className="log">
                    <svg viewBox="0 0 160 56" width="100%" aria-hidden="true"><rect x="2" y="2" width="156" height="52" rx="26" fill="#7da34f" stroke="#4f7a2c" strokeWidth="2" /><path d="M30 8v40M58 6v44M102 6v44M130 8v40" stroke="#5f8a37" strokeWidth="1.5" /><rect x="72" y="2" width="16" height="52" fill={BAND_FILL[g.color]} /></svg>
                  </span>
                  <span><b>{g.band}</b><span style={{ display: "block" }}>{g.name}</span><span className="bold" style={{ color: "var(--leaf)" }}>{u.card.from} {formatTHB(g.from, { hideZeroSatang: true })}</span></span>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      <section className="sec" aria-labelledby="steps-title">
        <div><h2 id="steps-title">{t.stepsTitle}</h2><p className="ink-muted sm">{t.stepsSub}</p></div>
        <ol className="steps">
          {t.steps.map((s) => (
            <li key={s.title}><div><h3>{s.title}</h3><p className="sm ink-muted">{s.body}</p></div></li>
          ))}
        </ol>
        <p className="receive"><b>{t.receive}</b>{t.ways.map((w) => <span key={w}>{w}</span>)}</p>
      </section>

      <section className="sec" style={{ paddingTop: 0 }} aria-label={t.factsLabel}>
        <ul className="facts">
          {t.facts.map((f, i) => (
            <li key={f.title} className="fact">
              {icon(FACT_ICONS[i])}
              <div><h3>{f.title}</h3><p className="sm ink-muted">{f.body}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <div className="band band--paper" id="branches">
        <section className="sec" aria-labelledby="branches-title">
          <div><h2 id="branches-title">{t.visit}</h2><p className="ink-muted sm">{t.visitSub(t.branches.length)}</p></div>
          <div className="branches">
            {t.branches.map((text, i) => ({ ...text, ...BRANCH_PLACES[i] })).map((b) => (
              <article key={b.name} className="branch">
                <div className="branch-head"><h3>{b.name}</h3></div>
                <p className="open"><svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>{b.hours}</p>
                <p className="sm ink-muted">{b.addr}</p>
                <p className="xs ink-muted">{b.note}</p>
                <div className="branch-actions">
                  <a className={`${buttonClass("primary")} btn-link`}
                    href={`https://www.google.com/maps/search/?api=1&query=${b.pin}`}
                    target="_blank" rel="noopener noreferrer">{icon(PIN)}{t.directions}</a>
                  <a className={`${buttonClass("secondary")} btn-link num`} href={telHref(b.tel)}>{b.tel.split("·")[0].trim()}</a>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

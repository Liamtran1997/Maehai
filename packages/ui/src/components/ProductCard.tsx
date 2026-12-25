import type { ReactNode } from "react";
import { formatTHB } from "../format";
import { LogMark, type BandColor } from "./LogMark";

export type ProductCardProps = {
  name: string;
  subtitle?: string;
  /** Integer satang: what the customer pays now. For a product with sizes, the cheapest size. */
  priceSatang: number;
  /** Sizes at different prices: the card says "from". */
  priceVaries?: boolean;
  /** A button of its own in the corner, such as "add to cart". Without it the corner is part of the link to the product. */
  action?: ReactNode;
  /** List price before a promotion; shown struck through when set. */
  originalPriceSatang?: number | null;
  promotionLabel?: string | null;
  badge?: { label: string; tone?: "yellow" | "red" };
  bands?: BandColor[];
  /** Rubber band colours tied on the log (yellow, red, green), shown as small dots beside the subtitle. */
  bandDots?: string[];
  imageSrc?: string;
  /** Small (400 px) copy of the photo. When present the browser picks it on narrow cards and saves the download. */
  thumbSrc?: string;
  href: string;
  /** Heading level of the product name. Use 2 when the card sits directly under the page's h1. */
  headingLevel?: 2 | 3;
  /** Load the photo right away. Set it on the first row, which is what the customer sees first. */
  eager?: boolean;
  /** Texts on the card. Thai by default. */
  labels?: { from: string; regularPrice: string; choose: string };
};

const THAI = { from: "เริ่มต้น", regularPrice: "ราคาปกติ", choose: "เลือก" };

export function ProductCard({ name, subtitle, priceSatang, priceVaries = false, action, originalPriceSatang, promotionLabel, badge, bands, bandDots, imageSrc, thumbSrc, href, headingLevel = 3, eager = false, labels = THAI }: ProductCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const shownBadge = badge ?? (promotionLabel ? { label: promotionLabel, tone: "red" as const } : undefined);
  return (
    <article className="mh-card">
      {shownBadge && <span className={`mh-badge${shownBadge.tone === "red" ? " mh-badge--red" : ""}`}>{shownBadge.label}</span>}
      <div className="mh-card__media">
        {imageSrc ? <img src={imageSrc} alt="" width={800} height={600} loading={eager ? "eager" : "lazy"}
          srcSet={thumbSrc ? `${thumbSrc} 400w, ${imageSrc} 800w` : undefined}
          sizes={thumbSrc ? "(min-width: 1000px) 25vw, (min-width: 640px) 33vw, 50vw" : undefined} /> : <LogMark bands={bands} />}
      </div>
      <div className="mh-card__body">
        {(!!subtitle || !!bandDots?.length) && (
          <p className="mh-card__sub">
            {bandDots?.map((c) => <i key={c} className={`dot c-${c}`} aria-hidden="true" />)}
            {subtitle}
          </p>
        )}
        <Heading className="mh-card__title"><a href={href}>{name}</a></Heading>
        <div className="mh-card__foot">
          <span className={`mh-price${originalPriceSatang ? " mh-price--sale" : ""}`}>
            {priceVaries && <small>{labels.from} </small>}{formatTHB(priceSatang, { hideZeroSatang: true })}
            {originalPriceSatang ? <s aria-label={`${labels.regularPrice} ${formatTHB(originalPriceSatang, { hideZeroSatang: true })}`}>{formatTHB(originalPriceSatang, { hideZeroSatang: true })}</s> : null}
          </span>
          {action ?? <span className="mh-card__go mh-card__go--text" aria-hidden="true">{labels.choose}</span>}
        </div>
      </div>
    </article>
  );
}

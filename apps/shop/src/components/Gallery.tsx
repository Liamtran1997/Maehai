"use client";
import { LogMark, type BandColor } from "@maehai/ui";
import { useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";

type Img = { id: number; url: string };

/** Product photos on the product page: the main photo plus a row of thumbnails. Falls back to the drawn log. */
export function Gallery({ images, name, bands, badge }: { images: Img[]; name: string; bands: BandColor[]; badge?: string }) {
  const [index, setIndex] = useState(0);
  const t = ui(useLang()).gallery;
  if (images.length === 0) {
    return (
      <div className="pdp-media">
        {badge && <span className="mh-badge">{badge}</span>}
        <LogMark bands={bands} />
      </div>
    );
  }
  const current = images[Math.min(index, images.length - 1)];
  return (
    <div>
      <div className="pdp-media" style={{ padding: 0, overflow: "hidden" }}>
        {badge && <span className="mh-badge" style={{ zIndex: 1 }}>{badge}</span>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.url} alt={images.length > 1 ? t.alt(name, index + 1, images.length) : name}
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 100%" }} />
      </div>
      {images.length > 1 && (
        <ul aria-label={t.label} className="pdp-thumbs">
          {images.map((im, i) => (
            <li key={im.id} style={{ flex: "none" }}>
              <button type="button" aria-label={t.view(i + 1)} aria-pressed={i === index} onClick={() => setIndex(i)}
                style={{ padding: 0, border: 0, background: "none", borderRadius: 10, outline: i === index ? "2px solid var(--leaf)" : "2px solid transparent", outlineOffset: 2, cursor: "pointer" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt="" style={{ width: 88, height: 66, objectFit: "cover", objectPosition: "50% 100%", borderRadius: 10, display: "block" }} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

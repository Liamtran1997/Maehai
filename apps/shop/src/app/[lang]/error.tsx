"use client";
import { useLang } from "../../i18n/context";
import { ui } from "../../i18n/ui";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = ui(useLang()).error;
  return (
    <section className="sec sec--narrow" style={{ textAlign: "center", paddingBlock: 72 }}>
      <h1 style={{ font: "500 28px/1.4 var(--font-display)" }}>{t.title}</h1>
      <p className="ink-muted">{t.body}</p>
      <div><button className="mh-btn mh-btn--primary" onClick={reset}>{t.retry}</button></div>
    </section>
  );
}

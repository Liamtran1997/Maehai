"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { shopPath, to, type Lang } from "../i18n";
import { ui } from "../i18n/ui";

/** TH | EN. Opens the page the customer is on in the other language, with its search or order token. The cart is shared.
 * Phones show only the other language, to leave room in the header. */
export function LangSwitch({ lang }: { lang: Lang }) {
  const path = shopPath(usePathname());
  const [tail, setTail] = useState("");
  useEffect(() => setTail(location.search + location.hash), [path]);
  return (
    <div className="langsw" role="group" aria-label={ui(lang).language}>
      <a href={path + tail} lang="th" hrefLang="th" title="ภาษาไทย" aria-current={lang === "th" ? "true" : undefined}>TH</a>
      <a href={to("en", path + tail)} lang="en" hrefLang="en" title="English" aria-current={lang === "en" ? "true" : undefined}>EN</a>
    </div>
  );
}

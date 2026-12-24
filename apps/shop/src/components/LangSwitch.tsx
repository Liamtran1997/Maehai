"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { shopPath, to, type Lang } from "../i18n";
import { ui } from "../i18n/ui";

function Links({ lang, tail }: { lang: Lang; tail: string }) {
  const path = shopPath(usePathname());
  return (
    <div className="langsw" role="group" aria-label={ui(lang).language}>
      <a href={path + tail} lang="th" hrefLang="th" title="ภาษาไทย" aria-current={lang === "th" ? "true" : undefined}>TH</a>
      <a href={to("en", path + tail)} lang="en" hrefLang="en" title="English" aria-current={lang === "en" ? "true" : undefined}>EN</a>
    </div>
  );
}

/** The search is known on the server, so the links are right even when they are tapped before the page's script has loaded. */
function WithSearch({ lang }: { lang: Lang }) {
  const search = useSearchParams().toString();
  const [hash, setHash] = useState("");
  useEffect(() => setHash(location.hash), [search]);
  return <Links lang={lang} tail={(search && `?${search}`) + hash} />;
}

/** TH | EN. Opens the page the customer is on in the other language, with its search or order token. The cart is shared.
 * Phones show only the other language, to leave room in the header. */
export function LangSwitch({ lang }: { lang: Lang }) {
  return <Suspense fallback={<Links lang={lang} tail="" />}><WithSearch lang={lang} /></Suspense>;
}

import type { Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans_Thai, Mitr } from "next/font/google";
import "@maehai/ui/styles.css";
import { notFound } from "next/navigation";
import { isLang, LANGS } from "../../i18n";
import { LangProvider } from "../../i18n/context";
import { pageMeta } from "../../i18n/meta";
import { ui } from "../../i18n/ui";
import { CartProvider } from "../../lib/cart";
import { ShopFooter } from "../../components/ShopFooter";
import { OfflinePage } from "../../components/OfflinePage";
import { TabBar } from "../../components/TabBar";
import { TestBanner } from "../../components/TestBanner";
import { Analytics } from "../../components/Analytics";

type Props = { children: ReactNode; params: Promise<{ lang: string }> };

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "th";
  const { title, description } = pageMeta(l, "/");
  return { title, description, manifest: `/${l}/app.webmanifest`, appleWebApp: { capable: true, title: ui(l).app.shortName } };
}

// "cover" uses the whole screen of phones with a swipe bar; the fixed bars add the room it needs (--safe-b in the styles).
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

// Fonts are served from the shop itself: no render-blocking stylesheet from Google, and a size-matched fallback while they load.
const mitr = Mitr({ weight: ["500"], subsets: ["thai", "latin"], display: "swap" });
const plexThai = IBM_Plex_Sans_Thai({ weight: ["400", "500", "600"], subsets: ["thai", "latin"], display: "swap" });
const plexMono = IBM_Plex_Mono({ weight: ["500"], subsets: ["latin"], display: "swap" });

// The design tokens name the families; this puts the self-hosted copies first.
const fontVars = {
  "--font-display": `${mitr.style.fontFamily}, "IBM Plex Sans Thai", system-ui, sans-serif`,
  "--font-sans": `${plexThai.style.fontFamily}, "Noto Sans Thai", system-ui, sans-serif`,
  "--font-mono": `${plexMono.style.fontFamily}, ui-monospace, Menlo, monospace`,
} as CSSProperties;

export default async function RootLayout({ children, params }: Props) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} style={fontVars}>
      <body><LangProvider lang={lang}><CartProvider><TestBanner /><Analytics />{children}<ShopFooter lang={lang} /><TabBar /><OfflinePage /></CartProvider></LangProvider></body>
    </html>
  );
}

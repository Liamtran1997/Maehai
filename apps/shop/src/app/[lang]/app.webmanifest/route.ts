import { isLang, LANGS, to } from "../../../i18n";
import { ui } from "../../../i18n/ui";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

/** What a phone needs to put the shop on its home screen. One per language, but both are the same app: they share the id. */
export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) return new Response(null, { status: 404 });
  const t = ui(lang);
  const icon = (file: string, sizes: string, purpose: string) => ({ src: `/brand/${file}`, sizes, type: "image/png", purpose });
  return new Response(JSON.stringify({
    id: "/", scope: "/", start_url: to(lang, "/"), lang, display: "standalone",
    name: t.shopName, short_name: t.app.shortName, description: t.shopTagline,
    background_color: "#f7f6ef", theme_color: "#ffffff",
    icons: [icon("icon-192.png", "192x192", "any"), icon("icon-512.png", "512x512", "any"), icon("icon-maskable-512.png", "512x512", "maskable")],
    shortcuts: [{ name: t.products, url: to(lang, "/products") }, { name: t.trackOrder, url: to(lang, "/track") }],
  }), { headers: { "Content-Type": "application/manifest+json; charset=utf-8" } });
}

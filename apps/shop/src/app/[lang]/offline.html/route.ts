import { isLang, LANGS } from "../../../i18n";
import { ui } from "../../../i18n/ui";
import { plainPage } from "../../../lib/plain-page";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

/** The page public/sw.js keeps on the phone and shows when there is no connection. Nothing else of the site is there then,
 * so the styles are inside and the only picture is the logo, kept beside it. After a change, raise VERSION in sw.js. */
export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) return new Response(null, { status: 404 });
  const { app: t } = ui(lang);
  return new Response(plainPage(lang, { title: t.offlineTitle, body: t.offlineBody, button: t.offlineRetry }, `<script>addEventListener("online",function(){location.reload()})</script>`),
    { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

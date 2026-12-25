import { isLang, LANGS } from "../../../i18n";
import { ui } from "../../../i18n/ui";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

/** The page public/sw.js keeps on the phone and shows when there is no connection. Nothing else of the site is there then,
 * so the styles are inside and the only picture is the logo, kept beside it. After a change, raise VERSION in sw.js. */
export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) return new Response(null, { status: 404 });
  const { app: t, logoAlt } = ui(lang);
  return new Response(`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>${t.offlineTitle}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;background:#f7f6ef;color:#231e17;font:16px/1.7 system-ui,sans-serif}h1{margin:12px 0 0;font-size:24px;line-height:1.4}p{margin:0;max-width:34ch;color:#5e584b}button{margin-top:12px;min-height:48px;padding:0 32px;border:0;border-radius:999px;background:#1f6b43;color:#fff;font:600 16px/1 system-ui,sans-serif}</style></head>
<body><img src="/brand/logo.png" alt="${logoAlt}" height="56"><h1>${t.offlineTitle}</h1><p>${t.offlineBody}</p><button type="button" onclick="location.reload()">${t.offlineRetry}</button>
<script>addEventListener("online",function(){location.reload()})</script></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

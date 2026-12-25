import type { Lang } from "../i18n";
import { ui } from "../i18n/ui";

/** A page that needs nothing else from the site but the logo: for when there is no connection, or no more pages for now. */
export const plainPage = (lang: Lang, t: { title: string; body: string; button: string }, script = "") => `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>${t.title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;background:#f7f6ef;color:#231e17;font:16px/1.7 system-ui,sans-serif}h1{margin:12px 0 0;font-size:24px;line-height:1.4}p{margin:0;max-width:34ch;color:#5e584b}button{margin-top:12px;min-height:48px;padding:0 32px;border:0;border-radius:999px;background:#1f6b43;color:#fff;font:600 16px/1 system-ui,sans-serif}</style></head>
<body><img src="/brand/logo.png" alt="${ui(lang).logoAlt}" height="56"><h1>${t.title}</h1><p>${t.body}</p><button type="button" onclick="location.reload()">${t.button}</button>
${script}</body></html>`;

import type { MetadataRoute } from "next";
import { SITE } from "../i18n/meta";

// The address is baked in when the shop is built. Without it (a test server) nothing should be found by search engines.
export default function robots(): MetadataRoute.Robots {
  if (!SITE) return { rules: { userAgent: "*", disallow: "/" } };
  const personal = ["/cart", "/checkout", "/orders/", "/track"];
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/django-admin", ...personal, ...personal.map((p) => `/en${p}`)] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}

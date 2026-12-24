import type { ReactNode } from "react";
import type { Lang } from "../../../i18n";
import { pageMeta } from "../../../i18n/meta";
import { ui } from "../../../i18n/ui";

// The page runs in the browser and cannot name itself, so its title is set here.
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  return pageMeta(lang, "/checkout", ui(lang).checkout.title, { personal: true });
}

export default ({ children }: { children: ReactNode }) => children;

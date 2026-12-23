import { ShopHeader } from "../../../../components/ShopHeader";
import { OrderView } from "../../../../components/OrderView";

import type { Lang } from "../../../../i18n";
import { ui } from "../../../../i18n/ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ lang: Lang; number: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const t = ui((await params).lang);
  return { title: `${t.order.title} | ${t.shopName}`, robots: { index: false } };
}

export default async function OrderPage({ params, searchParams }: { params: Params; searchParams: Promise<{ t?: string }> }) {
  const { lang, number } = await params;
  const { t } = await searchParams;
  return (
    <>
      <ShopHeader lang={lang} />
      <OrderView number={number} token={t ?? ""} />
    </>
  );
}

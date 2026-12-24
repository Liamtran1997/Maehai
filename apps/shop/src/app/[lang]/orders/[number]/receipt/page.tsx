import { Receipt } from "../../../../../components/Receipt";
import type { Lang } from "../../../../../i18n";
import { ui } from "../../../../../i18n/ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ lang: Lang; number: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { lang, number } = await params;
  return { title: `${ui(lang).receipt.title} ${number}`, robots: { index: false } };
}

export default async function ReceiptPage({ params, searchParams }: { params: Params; searchParams: Promise<{ t?: string }> }) {
  return <Receipt number={(await params).number} token={(await searchParams).t ?? ""} />;
}

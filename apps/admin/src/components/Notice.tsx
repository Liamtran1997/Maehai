import { t } from "../i18n";
export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="notice notice--warn" role="alert"><p>{error instanceof Error ? error.message : t("เกิดข้อผิดพลาด")}</p></div>;
}

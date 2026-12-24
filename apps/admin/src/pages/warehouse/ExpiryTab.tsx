import { Perm, WasteKind } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState } from "../../components/EmptyState";
import { ErrorNotice } from "../../components/Notice";
import { showDate, t } from "../../i18n";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { KEY, STOCK_KEYS, useRefresh } from "../../lib/queries";
import { useBranches } from "./shared";

/** What is past its date, or will be this week. Writing it off is the same waste entry as on the stock page, with its limits. */
export function ExpiryTab() {
  const { can } = useAuth();
  const reload = useRefresh();
  const branches = useBranches();
  const [asking, setAsking] = useState<string | null>(null);
  const q = useQuery({ queryKey: [KEY.expiring], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/expiring", { params: { query: {} } })) });
  const off = useMutation({ meta: { done: t("ตัดของหมดอายุแล้ว") },
    mutationFn: async (r: { branch: string; sku: string; can_write_off: number }) => unwrap(await api.POST("/api/admin/inventory/adjust", { body: { branch: r.branch, sku: r.sku, reason: "waste", waste_kind: WasteKind.EXPIRED, quantity: r.can_write_off, note: "" } })),
    onSuccess: () => { setAsking(null); reload(...STOCK_KEYS); },
  });
  return (
    <section className="apanel">
      <div><h2>{t("หมดอายุแล้วหรือภายใน 7 วัน")}</h2><p className="sm ink-muted">{t("ระบบถือว่าของที่หมดอายุก่อนถูกขายก่อน จำนวนจึงเป็นการประมาณ ดูของจริงก่อนตัด ของที่หมดอายุแล้วจะไม่ขายออนไลน์")}</p></div>
      <ErrorNotice error={q.error ?? off.error} />
      {q.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
      {q.data?.length === 0 && <EmptyState title={t("ไม่มีของใกล้หมดอายุ")} hint={t("ติดตามเฉพาะสินค้าที่ตั้งอายุไว้ในหน้าสินค้า และรับเข้าหลังจากตั้งแล้ว")} />}
      {!!q.data?.length && (
        <ul className="closed-days">{q.data.map((r) => {
          const key = `${r.branch}${r.sku}${r.expires_on}`;
          return (
            <li key={key}><div className="closed-days__row">
              <div className="grow"><b>{r.product_name} ({r.variant_label})</b> × {r.quantity}
                <span className="closed-days__note">{branches.data?.find((b) => b.code === r.branch)?.name ?? r.branch} · {r.expired ? <b className="stock-low">{t("หมดอายุแล้ว ขายได้ถึง {0}", showDate(r.expires_on))}</b> : t("ขายได้ถึง {0}", showDate(r.expires_on))}{r.can_write_off < r.quantity && ` · ${t("จองไว้ให้ออเดอร์ {0} ชิ้น", r.quantity - r.can_write_off)}`}</span></div>
              {r.expired && r.can_write_off > 0 && can(Perm.INVENTORY_ADJUST) && (asking === key ? (
                <div className="mh-row" style={{ gap: 8 }}>
                  <button type="button" className="mh-btn mh-btn--danger mh-btn--sm" disabled={off.isPending} onClick={() => off.mutate(r)}>{t("ตัด {0} ชิ้นเป็นของเสีย", r.can_write_off)}</button>
                  <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setAsking(null)}>{t("ไม่เปลี่ยน")}</button>
                </div>
              ) : <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { off.reset(); setAsking(key); }}>{t("ตัดของหมดอายุ")}</button>)}
            </div></li>
          );
        })}</ul>
      )}
    </section>
  );
}

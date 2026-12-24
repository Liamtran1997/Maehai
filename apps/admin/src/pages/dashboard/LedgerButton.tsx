import { LedgerKind } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { ErrorNotice } from "../../components/Notice";
import { label, t } from "../../i18n";
import { api, unwrap } from "../../lib/api";
import { downloadCsv } from "../../lib/csv";

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
const baht = (satang: number) => (satang / 100).toFixed(2);

/** Every amount in and out during these days, for the bookkeeper. */
export function LedgerButton({ first, last }: { first: string; last: string }) {
  const get = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.GET("/api/admin/reports/ledger", { params: { query: { date_from: first, date_to: last } } })),
    onSuccess: (rows) => downloadCsv(`maehai-${first}-${last}.csv`, [
      [t("วันที่"), t("เวลา"), t("รายการ"), t("คำสั่งซื้อ"), t("สถานะ"), t("เงินเข้า"), t("เงินออก"), t("ค่าสินค้า"), t("ค่าจัดส่ง"), t("ภาษีมูลค่าเพิ่มรวมในยอด"), t("ค่าธรรมเนียม"), t("วิธีชำระเงิน"), t("ช่องทาง"), t("สาขา"), t("เลขอ้างอิง")],
      ...rows.map((r) => {
        const back = r.kind === LedgerKind.REFUNDED;
        return [day.format(new Date(r.at)), back ? "" : clock.format(new Date(r.at)), label("LedgerKind", r.kind), r.order, label("OrderStatus", r.order_status), back ? "" : baht(r.amount_satang), back ? baht(r.amount_satang) : "",
          baht(r.goods_satang), baht(r.shipping_satang), baht(r.vat_satang), baht(r.fee_satang), label(back ? "RefundMethod" : "PaymentMethod", r.method), label("OrderChannel", r.channel), r.branch, r.reference];
      }),
    ]) });
  return (
    <div>
      <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={get.isPending} onClick={() => get.mutate()}>{get.isPending ? t("กำลังเตรียมไฟล์…") : t("ดาวน์โหลดเงินเข้าออกสำหรับบัญชี (CSV)")}</button>
      <ErrorNotice error={get.error} />
    </div>
  );
}

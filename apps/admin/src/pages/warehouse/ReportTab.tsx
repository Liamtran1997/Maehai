import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { KEY } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { today } from "../../lib/datetime";
import { useBranches } from "./shared";
import { unitText, t } from "../../i18n";

export function ReportTab() {
  const branches = useBranches();
  const [branch, setBranch] = useState("");
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const code = branch || branches.data?.[0]?.code || "";
  const report = useQuery({
    queryKey: [KEY.report, code, from, to],
    enabled: !!code && !!from && !!to,
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/reports/reconcile", { params: { query: { branch: code, date_from: from, date_to: to } } })),
  });
  const FLOW_LABEL: Record<string, string> = {
    receive: t("รับเข้า"), transfer_in: t("รับโอน"), transfer_out: t("โอนออก"), transfer_cancel: t("ยกเลิกส่ง"),
    return_in: t("รับคืน"), return_out: t("ส่งคืนคลัง"), sale: t("ขายออนไลน์"), counter_sale: t("ขายหน้าร้าน"), consume: t("เบิกใช้"),
    waste: t("ของเสีย"), count: t("นับจริง"), opening: t("ยอดยกมา"), correction: t("แก้ไข"),
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="toolbar">
        <select className="mh-select" aria-label={t("สาขา")} style={{ width: "auto" }} value={code} onChange={(e) => setBranch(e.target.value)}>
          {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        <input className="mh-input" type="date" aria-label={t("จากวันที่")} value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto" }} />
        <input className="mh-input" type="date" aria-label={t("ถึงวันที่")} value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }} />
      </div>
      <ErrorNotice error={report.error} />
      {report.data && (
        <>
          <p className="sm">
            {report.data.unbalanced === 0
              ? <span className="mh-status mh-status--done" data-glyph="✓">{t("ยอดตรงทุกรายการ")}</span>
              : <span className="mh-status mh-status--cancel" data-glyph="✕">{t("มี")} {report.data.unbalanced} {t("รายการที่ยอดไม่ตรง ต้องตรวจก่อน")}</span>}
            <span className="xs ink-muted"> {t("· ยอดปลายงวด = ยอดต้นงวด + การเคลื่อนไหวในช่วง และต้องเท่ากับของที่มีจริงในระบบ")}</span>
          </p>
          <div className="mh-tablewrap">
            <table className="mh-table">
              <thead><tr style={{ whiteSpace: "normal" }}><th>{t("รายการ")}</th><th className="r">{t("ต้นงวด")}</th><th>{t("การเคลื่อนไหว")}</th><th className="r">{t("ปลายงวด")}</th><th className="r">{t("มีอยู่")}</th><th className="r">{t("กำลังส่ง (เข้า/ออก)")}</th><th className="r">{t("หาย")}</th><th className="r">{t("ทิ้ง")}</th></tr></thead>
              <tbody>
                {report.data.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td className="wrap"><span className="bold">{r.name}</span><br /><span className="xs ink-muted">{unitText(r.unit)}</span></td>
                    <td className="r">{r.opening}</td>
                    <td className="wrap xs">{Object.entries(r.flows).filter(([, v]) => v !== "0").map(([k, v]) => `${FLOW_LABEL[k] ?? k} ${v.startsWith("-") ? v : `+${v}`}`).join(" · ") || "—"}</td>
                    <td className="r bold">{r.closing}</td>
                    <td className="r">{r.on_hand}{!r.balanced && <><br /><span className="mh-status mh-status--cancel" data-glyph="✕">{t("ไม่ตรง")}</span></>}</td>
                    <td className="r">{r.in_transit_in} / {r.in_transit_out}</td>
                    <td className="r">{r.lost}</td>
                    <td className="r">{r.discarded}</td>
                  </tr>
                ))}
                {report.data.rows.length === 0 && <tr><td colSpan={8} className="ink-muted">{t("ยังไม่มีการเคลื่อนไหวในช่วงนี้")}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

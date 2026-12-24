import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useBranches, useMaterials, WASTE_KINDS } from "./shared";
import { t } from "../../i18n";

/** Write-offs and withdrawals of materials (corrections go through a stock count), on their own so the materials page stays short. */
export function AdjustTab() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const mats = useMaterials();
  const branches = useBranches();
  const [adj, setAdj] = useState({ branch: "", material: "", reason: "waste", kind: "expired", quantity: "", note: "" });
  const refresh = () => { for (const k of ["materials", "stock", "report"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const adjust = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/materials/adjust", {
      body: { branch: adj.branch || branches.data?.[0]?.code || "", material_code: adj.material, reason: adj.reason, waste_kind: adj.reason === "waste" ? adj.kind : "", quantity: adj.quantity.trim(), note: adj.note },
    })),
    onSuccess: () => { setAdj({ ...adj, quantity: "", note: "" }); refresh(); },
  });
  const nav = useNavigate();
  const countOne = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts", {
      body: { branch: adj.branch || branches.data?.[0]?.code || "", skus: [], material_codes: [adj.material], note: "" },
    })),
    onSuccess: (d) => { for (const k of ["counts", "documents"]) void qc.invalidateQueries({ queryKey: [k] }); nav(`/warehouse?tab=counts&open=${d.number}`); },
  });
  if (!can("inventory.adjust")) return <p className="ink-muted">{t("ตำแหน่งของคุณไม่มีสิทธิ์ตัดหรือนับวัตถุดิบ")}</p>;
  return (
    <div style={{ maxWidth: 560 }}>
          <form className="apanel" onSubmit={(e) => { e.preventDefault(); adjust.mutate(); }}>
            <h2>{t("ตัดของเสีย / เบิกใช้")}</h2>
            <div className="form-grid">
              <div className="mh-field"><label className="mh-label" htmlFor="ab">{t("สาขา")}</label>
                <select className="mh-select" id="ab" value={adj.branch || branches.data?.[0]?.code || ""} onChange={(e) => setAdj({ ...adj, branch: e.target.value })}>
                  {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select></div>
              <div className="mh-field"><label className="mh-label" htmlFor="am">{t("รายการ")}</label>
                <select className="mh-select" id="am" value={adj.material} onChange={(e) => setAdj({ ...adj, material: e.target.value })} required>
                  <option value="">{t("— เลือก —")}</option>
                  {mats.data?.filter((m) => m.is_active).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
                </select></div>
              <div className="mh-field"><label className="mh-label" htmlFor="ar">{t("เหตุผล")}</label>
                <select className="mh-select" id="ar" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })}>
                  <option value="waste">{t("ของเสีย / หมดอายุ")}</option><option value="consume">{t("เบิกใช้ (ทำสินค้า)")}</option>
                </select></div>
              {adj.reason === "waste" && <div className="mh-field"><label className="mh-label" htmlFor="awk">{t("เสียเพราะ")}</label>
                <select className="mh-select" id="awk" value={adj.kind} onChange={(e) => setAdj({ ...adj, kind: e.target.value })}>{WASTE_KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}</select></div>}
              <div className="mh-field"><label className="mh-label" htmlFor="aq">{t("จำนวน")}</label><input className="mh-input num" id="aq" inputMode="decimal" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: e.target.value })} required /></div>
            </div>
            <div className="mh-field"><label className="mh-label" htmlFor="an">{adj.reason === "consume" ? t("เบิกไปทำอะไร") : t("หมายเหตุ")}</label><input className="mh-input" id="an" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} maxLength={200} required={adj.reason === "consume" || adj.kind === "other"} /></div>
            <ErrorNotice error={adjust.error} />
            <button className="mh-btn mh-btn--primary" type="submit" disabled={adjust.isPending || !adj.material}>{adjust.isPending ? t("กำลังบันทึก…") : t("บันทึก")}</button>
            <hr className="hr" />
            <p className="sm">{t("จำนวนในระบบไม่ตรงกับของจริง? นับรายการนี้แล้วระบบจะปรับให้")}</p>
            <button className="mh-btn mh-btn--secondary" type="button" disabled={countOne.isPending || !adj.material} onClick={() => countOne.mutate()}>{countOne.isPending ? t("กำลังเปิด…") : t("นับรายการนี้")}</button>
            <ErrorNotice error={countOne.error} />
          </form>
    </div>
  );
}

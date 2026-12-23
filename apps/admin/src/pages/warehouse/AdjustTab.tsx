import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useBranches, useMaterials } from "./shared";
import { t } from "../../i18n";

/** Write-offs, withdrawals and counts of materials, on their own so the materials page stays short. */
export function AdjustTab() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const mats = useMaterials();
  const branches = useBranches();
  const [adj, setAdj] = useState({ branch: "", material: "", reason: "waste", quantity: "", note: "" });
  const refresh = () => { for (const k of ["materials", "stock", "report"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const adjust = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/materials/adjust", {
      body: { branch: adj.branch || branches.data?.[0]?.code || "", material_code: adj.material, reason: adj.reason, quantity: adj.quantity.trim(), note: adj.note },
    })),
    onSuccess: () => { setAdj({ ...adj, quantity: "", note: "" }); refresh(); },
  });
  if (!can("inventory.adjust")) return <p className="ink-muted">{t("ตำแหน่งของคุณไม่มีสิทธิ์ตัดหรือนับวัตถุดิบ")}</p>;
  return (
    <div style={{ maxWidth: 560 }}>
          <form className="apanel" onSubmit={(e) => { e.preventDefault(); adjust.mutate(); }}>
            <h2>{t("ตัดของเสีย / เบิกใช้ / นับ")}</h2>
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
                  <option value="waste">{t("ของเสีย / หมดอายุ")}</option><option value="consume">{t("เบิกใช้ (ทำสินค้า)")}</option><option value="count">{t("นับสต็อกจริง")}</option>
                </select></div>
              <div className="mh-field"><label className="mh-label" htmlFor="aq">{t("จำนวน")}</label><input className="mh-input num" id="aq" inputMode="decimal" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: e.target.value })} required /></div>
            </div>
            <div className="mh-field"><label className="mh-label" htmlFor="an">{t("หมายเหตุ")}</label><input className="mh-input" id="an" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} maxLength={200} /></div>
            <ErrorNotice error={adjust.error} />
            <button className="mh-btn mh-btn--primary" type="submit" disabled={adjust.isPending || !adj.material}>{adjust.isPending ? t("กำลังบันทึก…") : t("บันทึก")}</button>
          </form>
    </div>
  );
}

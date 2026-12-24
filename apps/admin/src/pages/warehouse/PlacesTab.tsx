import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { KEY, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { t } from "../../i18n";

export function PlacesTab() {
  const reload = useRefresh();
  const places = useQuery({ queryKey: [KEY.branchSettings], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches/settings")) });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: async (code: string) => unwrap(await api.PUT("/api/admin/inventory/branches/{code}/line-group", {
      params: { path: { code } }, body: { line_group_id: (drafts[code] ?? "").trim() },
    })),
    onSuccess: (_d, code) => {
      setDrafts((d) => { const next = { ...d }; delete next[code]; return next; });
      reload(KEY.branchSettings);
    },
  });
  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 820 }}>
      <p className="sm ink-muted">{t("แจ้งเตือนคลังของแต่ละสาขาจะส่งเข้ากลุ่ม LINE ของสาขานั้น เว้นว่างไว้จะใช้กลุ่มกลางของร้าน รหัสกลุ่มขึ้นต้นด้วย C ดูได้จากบอท LINE (พิมพ์ /id ในกลุ่ม)")}</p>
      <ErrorNotice error={save.error} />
      <div className="mh-tablewrap">
        <table className="mh-table">
          <thead><tr><th>{t("สาขา")}</th><th>{t("ประเภท")}</th><th>{t("รหัสกลุ่ม LINE")}</th><th /></tr></thead>
          <tbody>
            {places.data?.map((p) => {
              const value = drafts[p.code] ?? p.line_group_id;
              return (
                <tr key={p.code}>
                  <td className="bold">{p.name}</td>
                  <td>{p.kind === "central" ? t("คลังกลาง") : t("สาขา")}</td>
                  <td><input className="mh-input" aria-label={t("รหัสกลุ่ม LINE {0}", p.name)} value={value} maxLength={64} placeholder={t("ใช้กลุ่มกลาง")}
                    onChange={(e) => setDrafts({ ...drafts, [p.code]: e.target.value })} /></td>
                  <td><button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={save.isPending || drafts[p.code] === undefined}
                    onClick={() => save.mutate(p.code)}>{t("บันทึก")}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

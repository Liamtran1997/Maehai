import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";

export function PlacesTab() {
  const qc = useQueryClient();
  const places = useQuery({ queryKey: ["branch-settings"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches/settings")) });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: async (code: string) => unwrap(await api.PUT("/api/admin/inventory/branches/{code}/line-group", {
      params: { path: { code } }, body: { line_group_id: (drafts[code] ?? "").trim() },
    })),
    onSuccess: (_d, code) => {
      setDrafts((d) => { const next = { ...d }; delete next[code]; return next; });
      void qc.invalidateQueries({ queryKey: ["branch-settings"] });
    },
  });
  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 820 }}>
      <p className="sm ink-muted">แจ้งเตือนคลังของแต่ละสาขาจะส่งเข้ากลุ่ม LINE ของสาขานั้น เว้นว่างไว้จะใช้กลุ่มกลางของร้าน รหัสกลุ่มขึ้นต้นด้วย C ดูได้จากบอท LINE (พิมพ์ /id ในกลุ่ม)</p>
      <ErrorNotice error={save.error} />
      <div className="mh-tablewrap">
        <table className="mh-table">
          <thead><tr><th>สาขา</th><th>ประเภท</th><th>รหัสกลุ่ม LINE</th><th /></tr></thead>
          <tbody>
            {places.data?.map((p) => {
              const value = drafts[p.code] ?? p.line_group_id;
              return (
                <tr key={p.code}>
                  <td className="bold">{p.name}</td>
                  <td>{p.kind === "central" ? "คลังกลาง" : "สาขา"}</td>
                  <td><input className="mh-input" aria-label={`รหัสกลุ่ม LINE ${p.name}`} value={value} maxLength={64} placeholder="ใช้กลุ่มกลาง"
                    onChange={(e) => setDrafts({ ...drafts, [p.code]: e.target.value })} /></td>
                  <td><button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={save.isPending || drafts[p.code] === undefined}
                    onClick={() => save.mutate(p.code)}>บันทึก</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

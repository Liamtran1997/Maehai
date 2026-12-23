import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Inventory } from "./Inventory";
import { SettingsTab } from "./warehouse/SettingsTab";
import { DocumentsTab } from "./warehouse/DocumentsTab";
import { ReportTab } from "./warehouse/ReportTab";
import { CountsTab } from "./warehouse/CountsTab";
import { DayCloseTab } from "./warehouse/DayCloseTab";

// Sections of the warehouse page. The tab is kept in the address (?tab=) so links can open a section directly.
const TABS = [
  { key: "stock", label: "สต็อก", perm: "inventory.view" },
  { key: "docs", label: "เอกสาร", perm: "inventory.view" },
  { key: "counts", label: "นับสต็อก", perm: "inventory.adjust" },
  { key: "dayclose", label: "ปิดยอดหน้าร้าน", perm: "inventory.adjust" },
  { key: "report", label: "รายงาน", perm: "inventory.view" },
  { key: "settings", label: "ตั้งค่า", perm: "inventory.receive" },
] as const;

const NEW_SLIPS = [
  { to: "/warehouse/new/receipt", title: "รับของเข้าคลังกลาง", sub: "จากแหล่งสินค้า · IN-", perm: "inventory.receive" },
  { to: "/warehouse/new/transfer", title: "ส่งของไปสาขา", sub: "จากคลังกลาง · TR-", perm: "inventory.transfer" },
  { to: "/warehouse/new/return", title: "สาขาส่งคืนคลัง", sub: "ของเกินหรือใกล้หมดอายุ · RT-", perm: "inventory.adjust" },
] as const;

export function Warehouse() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const visible = TABS.filter((t) => can(t.perm));
  const requested = params.get("tab");
  const tab = visible.find((t) => t.key === requested)?.key ?? visible[0]?.key ?? "stock";
  const [menuOpen, setMenuOpen] = useState(false);
  const newSlips = NEW_SLIPS.filter((n) => can(n.perm));
  return (
    <>
      <div className="topbar">
        <h1>คลังสินค้า</h1>
        {newSlips.length > 0 && (
          <div style={{ position: "relative" }}>
            <button type="button" className="mh-btn mh-btn--primary mh-btn--sm" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>สร้างเอกสาร ▾</button>
            {menuOpen && (
              <div role="menu" style={{ position: "absolute", right: 0, top: 44, zIndex: 5, width: 280, padding: 6, background: "var(--surface-200)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "var(--shadow-pop)", display: "flex", flexDirection: "column" }}>
                {newSlips.map((n) => (
                  <Link key={n.to} role="menuitem" to={n.to} className="nav" onClick={() => setMenuOpen(false)} style={{ minHeight: 52 }}>
                    <span><b style={{ display: "block", fontSize: 14 }}>{n.title}</b><span className="small muted">{n.sub}</span></span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="list-tabs" role="tablist" aria-label="ส่วนของคลัง">
        {visible.map((t) => (
          <button key={t.key} type="button" className="tab" role="tab" aria-selected={tab === t.key} aria-pressed={tab === t.key} onClick={() => setParams({ tab: t.key })}>{t.label}</button>
        ))}
      </div>
      {tab === "stock" && <Inventory />}
      {tab === "docs" && <DocumentsTab />}
      {tab === "counts" && <CountsTab />}
      {tab === "dayclose" && <DayCloseTab />}
      {tab === "report" && <ReportTab />}
      {tab === "settings" && <SettingsTab />}
    </>
  );
}

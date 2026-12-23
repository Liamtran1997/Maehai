import { useState } from "react";
import { MaterialsTab } from "./MaterialsTab";
import { AdjustTab } from "./AdjustTab";
import { SourcesTab } from "./SourcesTab";
import { PlacesTab } from "./PlacesTab";

const SETTINGS_PARTS = [
  { key: "materials", label: "วัตถุดิบ" },
  { key: "adjust", label: "ตัดของเสีย / เบิกใช้ / นับ" },
  { key: "sources", label: "แหล่งสินค้า" },
  { key: "places", label: "จุดเก็บและไลน์" },
] as const;

/** Settings in three parts, one at a time, so each screen stays short. */
export function SettingsTab() {
  const [part, setPart] = useState<(typeof SETTINGS_PARTS)[number]["key"]>("materials");
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div className="list-tabs" role="tablist" aria-label="ส่วนของการตั้งค่า">
        {SETTINGS_PARTS.map((p) => (
          <button key={p.key} type="button" role="tab" className="tab" aria-selected={part === p.key} aria-pressed={part === p.key} onClick={() => setPart(p.key)}>{p.label}</button>
        ))}
      </div>
      {part === "materials" && <MaterialsTab />}
      {part === "adjust" && <AdjustTab />}
      {part === "sources" && <SourcesTab />}
      {part === "places" && <PlacesTab />}
    </div>
  );
}

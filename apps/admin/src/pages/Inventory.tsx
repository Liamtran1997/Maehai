import { Perm } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { WASTE_KINDS } from "../lib/options";
import { Drawer } from "../components/Drawer";
import { Options } from "../components/Options";
import { BusyButton } from "../components/BusyButton";
import { KEY, STOCK_KEYS, useRefresh } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ImportPanel } from "./warehouse/ImportPanel";
import { useBranches } from "./warehouse/shared";
import { showDate, t, label } from "../i18n";

type Mode = "adjust" | "limits";

// Receiving goods happens only through a receipt slip at the central warehouse, and moving them between places through
// transfer slips. Wrong figures are corrected with a stock count. Here: what is thrown away.

export function Inventory() {
  const reload = useRefresh();
  const { can } = useAuth();
  const canAdjust = can(Perm.INVENTORY_ADJUST);
  const canApprove = can(Perm.INVENTORY_APPROVE);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [sku, setSku] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("adjust");
  const [form, setForm] = useState({ branch: "", kind: "expired", quantity: "", note: "", quota: "", line: "" });
  const [importing, setImporting] = useState(false);
  const [lowOnly, setLowOnly] = useState(params.get("low") === "1");       // the dashboard links straight to these
  const [menu, setMenu] = useState<string | null>(null);

  const branches = useBranches();
  const stock = useQuery({ queryKey: [KEY.stock, q], placeholderData: (p) => p, queryFn: async () => unwrap(await api.GET("/api/admin/inventory/stock", { params: { query: { q: q || undefined } } })) });
  const moves = useQuery({ queryKey: [KEY.movements, sku], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/movements", { params: { query: { sku: sku ?? undefined, limit: 20 } } })) });

  // Summary tiles and the "ใกล้หมด" filter are computed from the rows already loaded.
  const rows = stock.data ?? [];
  const isLow = (r: (typeof rows)[number]) => r.track_stock && r.levels.some((l) => Number(l.available) <= Number(l.low_stock_line));
  const isOut = (r: (typeof rows)[number]) => r.track_stock && r.levels.every((l) => Number(l.available) <= 0);
  const lowCount = rows.filter(isLow).length;
  const outCount = rows.filter(isOut).length;
  const trackedCount = rows.filter((r) => r.track_stock).length;
  const visible = lowOnly ? rows.filter(isLow) : rows;
  const row = stock.data?.find((r) => r.sku === sku);
  const refresh = () => reload(...STOCK_KEYS);

  const track = useMutation({
    mutationFn: async (v: { sku: string; track: boolean }) => unwrap(await api.POST("/api/admin/inventory/variants/{sku}/track", { params: { path: { sku: v.sku } }, body: { track: v.track } })),
    onSuccess: refresh,
  });
  const save = useMutation({ meta: { done: false },
    mutationFn: async () => {
      const qty = parseInt(form.quantity, 10);
      if (!Number.isInteger(qty) || qty <= 0) throw new Error(t("กรอกจำนวนเป็นตัวเลขเต็ม"));
      const branch = form.branch || branches.data?.[0]?.code || "";
      return unwrap(await api.POST("/api/admin/inventory/adjust", { body: { branch, sku: sku!, reason: "waste", waste_kind: form.kind, quantity: qty, note: form.note } }));
    },
    onSuccess: () => { setForm((f) => ({ ...f, quantity: "", note: "" })); refresh(); },
  });
  const countOne = useMutation({ meta: { done: t("เปิดใบนับแล้ว") },
    mutationFn: async (code: string) => unwrap(await api.POST("/api/admin/inventory/counts", { body: { branch: branchCode, skus: [code], material_codes: [], note: "" } })),
    onSuccess: (d) => { reload(...STOCK_KEYS); nav(`/warehouse?tab=counts&open=${d.number}`); },
  });
  const branchCode = form.branch || branches.data?.[0]?.code || "";
  const level = row?.levels.find((l) => l.branch === branchCode);
  // The limits form starts from what is saved, so a blank box always means "no limit / shop default" on purpose.
  const savedQuota = level?.online_quota ?? null;
  const savedLine = level?.low_stock_threshold ?? null;
  useEffect(() => {
    setForm((f) => ({ ...f, quota: savedQuota === null ? "" : String(savedQuota), line: savedLine === null ? "" : String(savedLine) }));
  }, [sku, branchCode, mode, savedQuota, savedLine]);
  const saveLimits = useMutation({ meta: { done: false },
    mutationFn: async () => {
      const num = (v: string, label: string) => {
        if (v.trim() === "") return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0) throw new Error(t("{0} ต้องเป็นตัวเลขเต็ม หรือเว้นว่างไว้", label));
        return n;
      };
      return unwrap(await api.PUT("/api/admin/inventory/levels", { body: { branch: branchCode, sku: sku!, online_quota: num(form.quota, t("โควตาออนไลน์")), low_stock_threshold: num(form.line, t("จุดเตือนของใกล้หมด")) } }));
    },
    onSuccess: refresh,
  });
  const soldOut = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/sold-out", { body: { branch: branchCode, sku: sku!, note: "" } })),
    onSuccess: refresh,
  });
  const open = (code: string) => { setSku(code); setImporting(false); save.reset(); saveLimits.reset(); soldOut.reset(); };
  const onSubmit = (e: FormEvent) => { e.preventDefault(); if (mode === "limits") saveLimits.mutate(); else save.mutate(); };

  const history = (
    <section className="apanel">
            <h2>{t("ประวัติ")}{row ? ` ${row.variant_label}` : t("ล่าสุด")}</h2>
            {moves.data?.length === 0 && <p className="ink-muted">{t("ยังไม่มีการเคลื่อนไหว")}</p>}
            <ol className="tl">
              {moves.data?.map((m, i) => (
                <li key={i} className="done">
                  <span className="pt" />
                  <div>
                    <h3><span className={m.delta < 0 ? "" : "bold"}>{m.delta > 0 ? "+" : ""}{m.delta}</span> · {label("StockReason", m.reason)}{m.waste_kind && ` (${label("WasteKind", m.waste_kind)})`}{!row && ` · ${m.product_name} (${m.variant_label})`}</h3>
                    <p className="xs ink-muted">{branches.data?.find((b) => b.code === m.branch)?.name} {t("· เหลือ")} {m.on_hand_after} · {showDate(m.created_at)} · {m.actor}{m.note ? ` · ${label("StockNote", m.note)}` : ""}{m.order_number && <> · <Link to={`/orders/${m.order_number}`}>{m.order_number}</Link></>}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
  );

  return (
    <>
      <form className="toolbar" role="search" onSubmit={(e) => e.preventDefault()}>
        <div className="searchbox">
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <label htmlFor="iq" style={{ position: "absolute", left: -9999 }}>{t("ค้นหาสินค้า")}</label>
          <input className="mh-input" id="iq" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาชื่อสินค้า")} />
        </div>
        <button type="button" className="mh-chip" aria-pressed={lowOnly} onClick={() => setLowOnly(!lowOnly)}>{t("เฉพาะที่ใกล้หมด")}</button>
        {canApprove && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setImporting(true); setSku(null); }}>{t("นำเข้าสต็อกจากไฟล์ CSV")}</button>}
      </form>
      <details className="help"><summary>{t("ตัวเลขในหน้านี้หมายถึงอะไร")}</summary><p>{t("รับของเข้า โอนไปสาขา และรับคืนทำในหน้า “คลังสินค้า” “ว่าง” คือของที่ขายได้จริง = มีอยู่ − จองไว้ให้คำสั่งซื้อที่ยังไม่ส่ง สินค้าที่ไม่เปิดนับสต็อกจะขายได้ไม่จำกัด เปิดนับหลังกรอกจำนวนจริงเข้าระบบแล้ว ถ้าตั้ง “โควตาออนไลน์” ไว้ ร้านออนไลน์จะขายได้ไม่เกินโควตาต่อวัน ส่วนที่เหลือเก็บไว้ขายหน้าร้าน")}</p></details>
      <ErrorNotice error={stock.error ?? track.error} />

      {stock.data && stock.data.length > 0 && trackedCount === 0 && (
        <div className="notice notice--info" role="note"><p>{t("ยังไม่มีสินค้าที่เปิดนับสต็อก ระบบจึงยังไม่ตัดสต็อกเมื่อขาย เปิดได้ที่ปุ่ม “จัดการ” ของแต่ละสินค้า แล้วรับของเข้าคลังกลางด้วย “สร้างเอกสาร”")}</p></div>
      )}

      {stock.data && (
        <div className="stock-tiles">
          <div className="mh-tile"><span className="mh-tile__label">{t("ใกล้หมด")}</span><span className="mh-tile__value" style={{ color: lowCount ? "var(--band-red)" : undefined }}>{lowCount} {t("รายการ##count")}</span><span className="small muted">{t("ต่ำกว่าจุดเตือนในสาขาใดสาขาหนึ่ง")}</span></div>
          <div className="mh-tile"><span className="mh-tile__label">{t("หมดแล้ว")}</span><span className="mh-tile__value">{outCount} {t("รายการ##count")}</span><span className="small muted">{t("ขายได้เป็นศูนย์ในทุกสาขา")}</span></div>
          <div className="mh-tile"><span className="mh-tile__label">{t("เปิดนับสต็อก")}</span><span className="mh-tile__value">{trackedCount} / {stock.data.length}</span><span className="small muted">{t("สินค้าที่ตัดสต็อกตามจำนวนจริง")}</span></div>
        </div>
      )}

      <div className="cols cols--2-1 stock-cols" style={{ alignItems: "start" }}>
        <div>
        <div className="mh-tablewrap stock-table">
          <table className="mh-table">
            <thead>
              <tr><th>{t("สินค้า")}</th>{branches.data?.map((b) => <th key={b.code} className="r" style={{ whiteSpace: "normal" }}>{b.name}<br /><span className="xs ink-muted" style={{ fontWeight: 400 }}>{t("ว่าง / มีอยู่ (จอง)")}</span></th>)}<th className="r">{t("กำลังส่ง")}</th><th><span style={{ position: "absolute", left: -9999 }}>{t("จัดการ")}</span></th></tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.sku} className={r.sku === sku ? "sel" : ""}>
                  <td><span className="bold">{r.product_name}</span>{r.is_hidden && <span className="mh-status mh-status--cancel" data-glyph="○" style={{ marginLeft: 8, fontSize: 12 }}>{t("ซ่อนอยู่")}</span>}<br /><span className="xs ink-muted">{r.variant_label} · {r.sku}</span></td>
                  {r.levels.map((l) => (
                    <td key={l.branch} className="r">
                      {r.track_stock || l.on_hand > 0 ? <span style={r.track_stock ? undefined : { opacity: 0.55 }}><span className={r.track_stock && l.available <= l.low_stock_line ? "stock-low" : "bold"}>{l.available}</span> <span className="xs ink-muted">/ {l.on_hand}{l.reserved ? ` (${l.reserved})` : ""}</span></span> : <span className="ink-muted">—</span>}
                      {r.track_stock && l.online_quota !== null && l.online_quota !== undefined && <><br /><span className="xs ink-muted">{t("ออนไลน์วันนี้")} {l.online_sold_today}/{l.online_quota}</span></>}
                    </td>
                  ))}
                  <td className="r">{r.in_transit > 0 ? <b>{r.in_transit}</b> : <span className="ink-muted">—</span>}</td>
                  <td style={{ position: "relative" }}>
                    <button className="mh-btn mh-btn--secondary mh-btn--sm" aria-haspopup="menu" aria-expanded={menu === r.sku} aria-label={t("จัดการ {0} {1}", r.product_name, r.variant_label)} onClick={() => setMenu(menu === r.sku ? null : r.sku)}>{t("จัดการ ▾")}</button>
                    {menu === r.sku && (
                      <div role="menu" style={{ position: "absolute", right: 0, top: 40, zIndex: 3, minWidth: 200, padding: 6, background: "var(--surface-200)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "var(--shadow-pop)", display: "flex", flexDirection: "column" }}>
                        <button role="menuitem" type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ justifyContent: "flex-start", border: 0 }} onClick={() => { setMenu(null); open(r.sku); }}>{canAdjust ? t("ปรับสต็อก") : t("ดูประวัติ")}</button>
                        {canAdjust && (r.track_stock ? canApprove : true) && (
                          <button role="menuitem" type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ justifyContent: "flex-start", border: 0 }} disabled={track.isPending} onClick={() => { setMenu(null); track.mutate({ sku: r.sku, track: !r.track_stock }); }}>{r.track_stock ? t("ปิดการนับสต็อก") : t("เปิดการนับสต็อก")}</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {stock.data?.length === 0 && <tr><td colSpan={(branches.data?.length ?? 0) + 3} className="ink-muted">{t("ไม่พบสินค้า")}</td></tr>}
              {stock.data && stock.data.length > 0 && visible.length === 0 && <tr><td colSpan={(branches.data?.length ?? 0) + 3} className="ink-muted">{t("ไม่มีสินค้าที่ใกล้หมด")}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="stock-cards xs ink-muted" style={{ textAlign: "right", margin: "0 16px 6px" }}>{t("ว่าง / มีอยู่ (จอง)")}</p>
        <ul className="stock-cards" aria-label={t("สต็อกในแต่ละสาขา")}>
          {visible.map((r) => (
            <li key={r.sku} className="stock-card">
              <div><b>{r.product_name}</b> ({r.variant_label}){r.is_hidden && <span className="mh-status mh-status--cancel" data-glyph="○" style={{ marginLeft: 8, fontSize: 12 }}>{t("ซ่อนอยู่")}</span>}</div>
              {r.track_stock ? (
                <dl>
                  {r.levels.map((l) => (
                    <Fragment key={l.branch}>
                      <dt>{branches.data?.find((b) => b.code === l.branch)?.name ?? l.branch}</dt>
                      <dd><span className={l.available <= l.low_stock_line ? "stock-low" : "bold"}>{l.available}</span> <span className="xs ink-muted">/ {l.on_hand}{l.reserved > 0 && ` (${l.reserved})`}</span>{l.online_quota != null && <><br /><span className="xs ink-muted">{t("ออนไลน์วันนี้")} {l.online_sold_today}/{l.online_quota}</span></>}</dd>
                    </Fragment>
                  ))}
                  {r.in_transit > 0 && <><dt>{t("กำลังส่ง")}</dt><dd><b>{r.in_transit}</b></dd></>}
                </dl>
              ) : <span className="sm ink-muted">{t("ยังไม่เปิดนับสต็อก")}</span>}
              {canAdjust && (
                <div className="mh-row" style={{ gap: 8 }}>
                  <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("จัดการ {0} {1}", r.product_name, r.variant_label)} onClick={() => open(r.sku)}>{t("ปรับสต็อก")}</button>
                  {(!r.track_stock || canApprove) && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={track.isPending} onClick={() => track.mutate({ sku: r.sku, track: !r.track_stock })}>{r.track_stock ? t("ปิดการนับสต็อก") : t("เปิดการนับสต็อก")}</button>}
                </div>
              )}
            </li>
          ))}
          {stock.data && visible.length === 0 && <li className="stock-card ink-muted">{stock.data.length === 0 ? t("ไม่พบสินค้า") : t("ไม่มีสินค้าที่ใกล้หมด")}</li>}
        </ul>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div className="apanel"><p className="ink-muted">{t("เลือก “ปรับสต็อก” ที่สินค้าในตารางเพื่อตัดของเสีย นับรายการนั้น หรือตั้งโควตาออนไลน์")}</p></div>
          {!row && history}
        </div>
      </div>

      {importing && canApprove && <Drawer title={t("นำเข้าสต็อกจากไฟล์ CSV")} onClose={() => setImporting(false)}><ImportPanel onDone={refresh} /></Drawer>}
      {!importing && row && canAdjust && (
        <Drawer key={row.sku} title={`${row.product_name} (${row.variant_label})`} onClose={() => setSku(null)}>
          <form className="apanel" onSubmit={onSubmit}>
              {!row.track_stock && <div className="notice notice--info"><p>{t("สินค้านี้ยังไม่เปิดนับสต็อก ลูกค้าสั่งได้ไม่จำกัด กรอกจำนวนแล้วกด “เปิด” ในตารางเพื่อเริ่มตัดสต็อก")}</p></div>}
              <div className="seg" role="group" aria-label={t("ประเภทการปรับ")}>
                <button type="button" aria-pressed={mode === "adjust"} onClick={() => setMode("adjust")}>{t("ตัดของเสีย")}</button>
                <button type="button" aria-pressed={mode === "limits"} onClick={() => setMode("limits")}>{t("โควตา / จุดเตือน")}</button>
              </div>
              <div className="form-grid">
                <div className="mh-field"><label className="mh-label" htmlFor="ib">{t("สาขา")}</label>
                  <select className="mh-select" id="ib" value={form.branch || branches.data?.[0]?.code} onChange={(e) => setForm({ ...form, branch: e.target.value })}>{branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></div>
                {mode === "adjust" && (
                  <div className="mh-field"><label className="mh-label" htmlFor="ir">{t("เสียเพราะ")}</label>
                    <select className="mh-select" id="ir" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><Options items={WASTE_KINDS} /></select></div>
                )}
              </div>
              {mode === "limits" ? (
                <>
                  <p className="sm ink-muted">{t("ที่สาขานี้ ว่างทั้งหมด")} {level?.available ?? 0} {t("ชิ้น · ร้านออนไลน์ขายได้อีกวันนี้")} {level?.online_available ?? 0} {t("ชิ้น")}{level?.online_quota != null ? t(" (ขายไปแล้ว {0} จากโควตา {1})", level.online_sold_today, level.online_quota) : t(" (ไม่จำกัดโควตา)")}</p>
                  <div className="mh-field"><label className="mh-label" htmlFor="iquota">{t("โควตาออนไลน์ต่อวัน")}</label>
                    <input className="mh-input num" id="iquota" inputMode="numeric" value={form.quota} placeholder={t("ไม่จำกัด")} onChange={(e) => setForm({ ...form, quota: e.target.value })} />
                    <p className="xs ink-muted">{t("จำนวนสูงสุดที่ร้านออนไลน์ขายได้ต่อวันจากสาขานี้ ที่เหลือเก็บไว้ขายหน้าร้าน เว้นว่าง = ไม่จำกัด (ขายได้จนสต็อกหมด) นับใหม่ทุกเที่ยงคืน")}</p></div>
                  <div className="mh-field"><label className="mh-label" htmlFor="iline">{t("จุดเตือนของใกล้หมด")}</label>
                    <input className="mh-input num" id="iline" inputMode="numeric" value={form.line} placeholder={t("ค่ากลาง {0}", level?.low_stock_line ?? 5)} onChange={(e) => setForm({ ...form, line: e.target.value })} />
                    <p className="xs ink-muted">{t("แจ้งทาง LINE หนึ่งครั้งเมื่อของว่างลดลงถึงจำนวนนี้ เว้นว่าง = ใช้ค่ากลางของร้าน")}</p></div>
                  <ErrorNotice error={saveLimits.error ?? soldOut.error} />
                  {saveLimits.isSuccess && <div className="notice notice--ok" role="status"><p>{t("บันทึกแล้ว")}</p></div>}
                  {soldOut.isSuccess && <div className="notice notice--ok" role="status"><p>{t("หยุดขายออนไลน์แล้ว สต็อกที่เหลือคือของที่จองไว้ให้คำสั่งซื้อเท่านั้น")}</p></div>}
                  <BusyButton busy={saveLimits.isPending}>{t("บันทึกโควตาและจุดเตือน")}</BusyButton>
                  <button type="button" className="mh-btn mh-btn--danger" disabled={soldOut.isPending || !row.track_stock}
                    onClick={() => { if (window.confirm(t("ขายหน้าร้านหมดแล้วใช่ไหม ร้านออนไลน์จะหยุดขายสินค้านี้ที่สาขานี้ทันที (คำสั่งซื้อที่จองไว้แล้วยังส่งได้ตามปกติ)"))) soldOut.mutate(); }}>
                    {soldOut.isPending ? t("กำลังบันทึก…") : t("หมดหน้าร้าน — หยุดขายออนไลน์ทันที")}
                  </button>
                  {!row.track_stock && <p className="xs ink-muted">{t("ต้องเปิดนับสต็อกของสินค้านี้ก่อน จึงใช้ปุ่มนี้ได้")}</p>}
                </>
              ) : (
                <>
                  <div className="mh-field"><label className="mh-label" htmlFor="iqty">{t("จำนวนที่ตัดออก")}</label><input className="mh-input num" id="iqty" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></div>
                  <div className="mh-field"><label className="mh-label" htmlFor="in">{form.kind === "other" ? t("หมายเหตุ") : t("หมายเหตุ (ถ้ามี)")}</label><input className="mh-input" id="in" required={form.kind === "other"} maxLength={200} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t("เช่น ล็อตเช้า")} /></div>
                  <ErrorNotice error={save.error} />
                  {save.isSuccess && <div className="notice notice--ok" role="status"><p>{t("บันทึกแล้ว")}</p></div>}
                  <BusyButton busy={save.isPending}>{t("บันทึก")}</BusyButton>
                  <p className="xs ink-muted">{t("ลดต่ำกว่าจำนวนที่จองไว้ไม่ได้ ถ้าเกินวงเงินของสาขาวันนี้ ให้เจ้าของร้านหรือผู้จัดการบันทึก")}</p>
                  <hr className="hr" />
                  <p className="sm">{t("จำนวนในระบบไม่ตรงกับของจริง? นับรายการนี้แล้วระบบจะปรับให้")}</p>
                  <BusyButton busy={countOne.isPending} look="secondary" busyText={t("กำลังเปิด…")} disabled={!row.track_stock} type="button" onClick={() => countOne.mutate(row.sku)}>{t("นับรายการนี้")}</BusyButton>
                  <ErrorNotice error={countOne.error} />
                </>
              )}
            </form>
          {history}
        </Drawer>
      )}
    </>
  );
}

import { BranchKind } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { BusyButton } from "../../components/BusyButton";
import { STOCK_KEYS, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { Created, LineBuilder, itemOptions, toApiLines, useBranches, useMaterials, useSources, useStockItems, type Line } from "./shared";
import { useUnsaved } from "../../lib/unsaved";
import { t, label } from "../../i18n";

const KINDS: Record<string, { title: string; back: string }> = {
  receipt: { title: t("รับของเข้าคลังกลาง"), back: t("ใบรับสินค้า") },
  transfer: { title: t("ส่งของไปสาขา"), back: t("ใบส่งสินค้า") },
  return: { title: t("สาขาส่งคืนคลัง"), back: t("ใบคืนสินค้า") },
};

const typed = (lines: Line[], ...texts: string[]) => lines.some((l) => l.item || l.quantity || l.cost) || texts.some((x) => x.trim() !== "");

/** Creating a slip is its own page: /warehouse/new/receipt, /new/transfer or /new/return. */
export function NewSlipPage() {
  const { kind = "" } = useParams();
  const info = KINDS[kind];
  if (!info) return <Navigate to="/warehouse?tab=docs" replace />;
  return (
    <>
      <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><Link to="/warehouse?tab=docs">{t("คลังสินค้า")}</Link><span aria-hidden="true">›</span><span>{info.title}</span></nav>
      <div className="page-head">
        <div><h1>{info.title}</h1></div>
      </div>
      {kind === "receipt" && <ReceiptTab />}
      {kind === "transfer" && <TransferTab />}
      {kind === "return" && <StoreReturnTab />}
    </>
  );
}

export function ReceiptTab() {
  const reload = useRefresh();
  const sources = useSources();
  const stock = useStockItems();
  const mats = useMaterials();
  const [sourceId, setSourceId] = useState("");
  const [supplierRef, setSupplierRef] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([{ item: "", quantity: "", cost: "" }]);
  const [created, setCreated] = useState<string | null>(null);
  useUnsaved(typed(lines, supplierRef, note));
  const save = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/receipts", {
      body: { source_id: Number(sourceId), supplier_ref: supplierRef, note, lines: toApiLines(lines, true) },
    })),
    onSuccess: (d) => {
      setCreated(d.number); setLines([{ item: "", quantity: "", cost: "" }]); setSupplierRef(""); setNote("");
      reload(...STOCK_KEYS);
    },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); setCreated(null); save.mutate(); };
  return (
    <form className="apanel" style={{ maxWidth: 820 }} onSubmit={onSubmit}>
      <h2>{t("รับของจากแหล่งสินค้าเข้าคลังกลาง")}</h2>
      <p className="sm ink-muted">{t("ของเข้าคลังกลางทันที ไม่ต้องรอสาขายืนยัน ระบุแหล่งที่มาและเลขใบส่งของ (ถ้ามี)")}</p>
      <div className="form-grid">
        <div className="mh-field"><label className="mh-label" htmlFor="rs">{t("แหล่งสินค้า")}</label>
          <select className="mh-select" id="rs" value={sourceId} onChange={(e) => setSourceId(e.target.value)} required>
            <option value="">{t("— เลือกแหล่ง —")}</option>
            {sources.data?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name} ({label("SourceKind", s.kind)})</option>)}
          </select></div>
        <div className="mh-field"><label className="mh-label" htmlFor="rref">{t("เลขใบส่งของ/บิลของแหล่ง")}</label><input className="mh-input" id="rref" value={supplierRef} onChange={(e) => setSupplierRef(e.target.value)} maxLength={60} /></div>
      </div>
      <div className="mh-field"><span className="mh-label">{t("รายการ")}</span>
        <LineBuilder lines={lines} onChange={setLines} items={itemOptions(stock.data, mats.data, true)} withCost />
        <span className="mh-help">{lines.some((l) => l.item && !l.cost.trim()) ? t("บางรายการยังไม่มีราคาทุน บันทึกได้ แต่จะยังคิดต้นทุนไม่ได้") : t("ราคาทุนต่อหน่วยเป็นบาท เห็นเฉพาะเจ้าของร้านและผู้จัดการ")}</span>
      </div>
      <div className="mh-field"><label className="mh-label" htmlFor="rnote">{t("หมายเหตุ")}</label><input className="mh-input" id="rnote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></div>
      <Created number={created} />
      <ErrorNotice error={save.error} />
      <BusyButton busy={save.isPending} disabled={!sourceId || !lines.some((l) => l.item)}>{t("บันทึกใบรับสินค้า")}</BusyButton>
      <p className="xs ink-muted">{t("ยังไม่มีรายการ? สร้างแหล่งสินค้า วัตถุดิบ หรือวัสดุก่อนในแท็บที่เกี่ยวข้อง")}</p>
      <p className="xs"><Link to="/warehouse?tab=stock">{t("กลับไปหน้าสต็อก")}</Link></p>
    </form>
  );
}

export function TransferTab() {
  const reload = useRefresh();
  const branches = useBranches();
  const stock = useStockItems();
  const mats = useMaterials();
  const stores = branches.data?.filter((b) => b.kind === BranchKind.STORE) ?? [];
  const [to, setTo] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [carrier, setCarrier] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([{ item: "", quantity: "", cost: "" }]);
  const [created, setCreated] = useState<string | null>(null);
  useUnsaved(typed(lines, vehicle, carrier, note));
  const save = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/transfers", {
      body: { to_branch: to || stores[0]?.code || "", vehicle, carrier, note, lines: toApiLines(lines, false) },
    })),
    onSuccess: (d) => {
      setCreated(d.number); setLines([{ item: "", quantity: "", cost: "" }]); setVehicle(""); setCarrier(""); setNote("");
      reload(...STOCK_KEYS);
    },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); setCreated(null); save.mutate(); };
  return (
    <form className="apanel" style={{ maxWidth: 820 }} onSubmit={onSubmit}>
      <h2>{t("ส่งของจากคลังกลางไปสาขา")}</h2>
      <p className="sm ink-muted">{t("ของจะออกจากคลังกลางทันที และจะเข้าสาขาเมื่อผู้จัดการสาขาตรวจรับแล้วเท่านั้น")}</p>
      <div className="form-grid">
        <div className="mh-field"><label className="mh-label" htmlFor="tto">{t("ไปสาขา")}</label>
          <select className="mh-select" id="tto" value={to || stores[0]?.code || ""} onChange={(e) => setTo(e.target.value)}>
            {stores.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select></div>
        <div className="mh-field"><label className="mh-label" htmlFor="tveh">{t("รถที่ใช้ส่ง")}</label><input className="mh-input" id="tveh" value={vehicle} onChange={(e) => setVehicle(e.target.value)} maxLength={100} placeholder={t("เช่น กระบะขาว กข-1234")} required /></div>
        <div className="mh-field"><label className="mh-label" htmlFor="tcar">{t("ผู้นำส่ง (ถ้ามี)")}</label><input className="mh-input" id="tcar" value={carrier} onChange={(e) => setCarrier(e.target.value)} maxLength={100} /></div>
      </div>
      <div className="mh-field"><span className="mh-label">{t("รายการ")}</span>
        <LineBuilder lines={lines} onChange={setLines} items={itemOptions(stock.data, mats.data)} />
      </div>
      <div className="mh-field"><label className="mh-label" htmlFor="tnote">{t("หมายเหตุ")}</label><input className="mh-input" id="tnote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></div>
      <Created number={created} />
      <ErrorNotice error={save.error} />
      <BusyButton busy={save.isPending} disabled={!vehicle.trim() || !lines.some((l) => l.item)}>{t("บันทึกใบส่งสินค้า")}</BusyButton>
    </form>
  );
}

export function StoreReturnTab() {
  const reload = useRefresh();
  const branches = useBranches();
  const stock = useStockItems();
  const mats = useMaterials();
  const stores = branches.data?.filter((b) => b.kind === BranchKind.STORE) ?? [];
  const [branch, setBranch] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([{ item: "", quantity: "", cost: "" }]);
  const [created, setCreated] = useState<string | null>(null);
  useUnsaved(typed(lines, note));
  const save = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/returns", {
      body: { branch: branch || stores[0]?.code || "", note, lines: toApiLines(lines, false) },
    })),
    onSuccess: (d) => {
      setCreated(d.number); setLines([{ item: "", quantity: "", cost: "" }]); setNote("");
      reload(...STOCK_KEYS);
    },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); setCreated(null); save.mutate(); };
  return (
    <form className="apanel" style={{ maxWidth: 820 }} onSubmit={onSubmit}>
      <h2>{t("สาขาส่งของคืนคลังกลาง")}</h2>
      <p className="sm ink-muted">{t("ใช้เมื่อสาขามีของเกินหรือใกล้หมดอายุ ของจะออกจากสาขาทันทีและกลับเข้าคลังกลางเมื่อคลังกลางรับแล้ว")}</p>
      <div className="mh-field"><label className="mh-label" htmlFor="rbr">{t("สาขา")}</label>
        <select className="mh-select" id="rbr" value={branch || stores[0]?.code || ""} onChange={(e) => setBranch(e.target.value)}>
          {stores.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select></div>
      <div className="mh-field"><span className="mh-label">{t("รายการ")}</span>
        <LineBuilder lines={lines} onChange={setLines} items={itemOptions(stock.data, mats.data, true)} />
      </div>
      <div className="mh-field"><label className="mh-label" htmlFor="rnote2">{t("เหตุผล")}</label><input className="mh-input" id="rnote2" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></div>
      <Created number={created} />
      <ErrorNotice error={save.error} />
      <BusyButton busy={save.isPending} disabled={!lines.some((l) => l.item)}>{t("บันทึกใบคืนสินค้า")}</BusyButton>
    </form>
  );
}

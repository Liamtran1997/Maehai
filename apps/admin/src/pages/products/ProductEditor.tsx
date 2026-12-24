import { Perm } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { BusyButton } from "../../components/BusyButton";
import { KEY, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { PriceHistory } from "../../components/PriceHistory";
import { api, unwrap, uploadFile, type AdminCategory, type AdminProduct } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { PublishPanel } from "./PublishPanel";
import { BADGES, BANDS, blankVariant, formSummary, fromProduct, toPayload, type Form, type VariantForm } from "./form";
import { confirmLeave, useUnsaved } from "../../lib/unsaved";
import { t } from "../../i18n";

/** Add or edit one product: details, photos, sizes and prices. */
export function ProductEditor({ initial, categories, onClose }: { initial: Form; categories: AdminCategory[]; onClose: () => void }) {
  const reload = useRefresh();
  const { can } = useAuth();
  const canEdit = can(Perm.CATALOG_EDIT);
  const canPrice = can(Perm.PRICING_MANAGE);
  const [form, setForm] = useState<Form>(initial);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<File[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);
  // Escape closes the enlarged photo, like clicking outside it.
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  const previews = useMemo(() => pending.map((f) => URL.createObjectURL(f)), [pending]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const refresh = () => reload(KEY.products);
  // Photos of a saved product are stored at once, so they are never "unsaved".
  const snapshot = (f: Form) => JSON.stringify({ ...f, images: undefined });
  const [saved, setSaved] = useState(() => snapshot(initial));
  useUnsaved(canEdit && (snapshot(form) !== saved || pending.length > 0));
  const close = () => { if (confirmLeave()) onClose(); };

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const body = toPayload(f);
      if (typeof body === "string") throw new Error(body);
      return f.id
        ? unwrap(await api.PUT("/api/admin/catalog/products/{product_id}", { params: { path: { product_id: f.id } }, body }))
        : unwrap(await api.POST("/api/admin/catalog/products", { body }));
    },
    // Keep the panel open on the saved product so a new product can get its photo straight away.
    onSuccess: (p) => {
      const fresh = fromProduct(p);
      setForm(fresh); setSaved(snapshot(fresh)); setFormError(null); refresh();
      // Photos picked before the product existed go up now that it has an id.
      if (pending.length) { upload.mutate({ id: p.id, files: pending }); setPending([]); }
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : t("บันทึกไม่สำเร็จ")),
  });
  // Gallery actions. Each returns the whole product, so the photo strip always matches the server.
  const applyImages = (p: AdminProduct) => { setForm((f) => ({ ...f, images: p.images })); refresh(); };
  const upload = useMutation({
    mutationFn: async ({ id, files }: { id: number; files: File[] }) => {
      let last: AdminProduct | null = null;
      for (const file of files) last = await uploadFile<AdminProduct>(`/api/admin/catalog/products/${id}/images`, "image", file);
      return last!;
    },
    onSuccess: applyImages,
  });
  const removeImage = useMutation({
    mutationFn: async (imageId: number) => unwrap(await api.DELETE("/api/admin/catalog/products/{product_id}/images/{image_id}", { params: { path: { product_id: form.id!, image_id: imageId } } })),
    onSuccess: applyImages,
  });
  const reorder = useMutation({
    mutationFn: async (ids: number[]) => unwrap(await api.PUT("/api/admin/catalog/products/{product_id}/image-order", { params: { path: { product_id: form.id! } }, body: { ids } })),
    onSuccess: applyImages,
  });

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setVariant = (i: number, patch: Partial<VariantForm>) => setForm((f) => ({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const onSubmit = (e: FormEvent) => { e.preventDefault(); setFormError(null); save.mutate(form); };

  return (
    <>
      <div className="cols" style={{ alignItems: "start" }}>
        <form className="product-editor" onSubmit={onSubmit}>
          {!canEdit && <div className="notice notice--info"><p>{t("ตำแหน่งของคุณดูสินค้าได้อย่างเดียว")}</p></div>}
          {canEdit && !canPrice && <div className="notice notice--info"><p>{t("ตำแหน่งของคุณแก้ข้อมูลสินค้าได้ แต่แก้ราคาไม่ได้")}</p></div>}
          <fieldset disabled={!canEdit} style={{ border: 0, margin: 0, padding: 0, display: "contents" }}>
          <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><button type="button" className="link-btn" onClick={close}>{t("สินค้า")}</button><span aria-hidden="true"> › </span><span>{form.id ? form.name || t("แก้ไขสินค้า") : t("เพิ่มสินค้า")}</span></nav>
          <div className="page-head">
            <div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <h1>{form.id ? form.name || t("แก้ไขสินค้า") : t("เพิ่มสินค้าใหม่")}</h1>
                {form.id && <span className={`mh-status ${form.is_active ? "mh-status--done" : "mh-status--paid"}`} data-glyph={form.is_active ? "✓" : "○"}>{form.is_active ? t("แสดงบนหน้าร้าน") : t("ซ่อนอยู่")}</span>}
              </div>
              <p>{form.id ? formSummary(form, categories.find((c) => c.slug === form.category_slug)?.name ?? "—") : t("บันทึกสินค้าก่อน แล้วจึงเพิ่มรูปและประวัติราคาได้")}</p>
            </div>
            {form.id && canEdit && (
              <div className="actions">
                {form.is_active && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => set("is_active", false)}>{t("ซ่อนจากหน้าร้าน")}</button>}
              </div>
            )}
          </div>
          {form.id && canEdit && !form.is_active && <PublishPanel form={form} busy={save.isPending} onPublish={() => save.mutate({ ...form, is_active: true })} />}
          <div className="editor-grid">
          <nav className="sectionnav" aria-label={t("หัวข้อในหน้านี้")}>
            <a href="#p-basic">{t("ข้อมูลหลัก")}</a><a href="#p-photos">{t("รูปภาพ")}</a><a href="#p-sizes">{t("ขนาดและราคา")}</a><a href="#p-shop">{t("การแสดงหน้าร้าน")}</a><a href="#p-detail">{t("รายละเอียด อย. การเก็บ")}</a><a href="#p-english">{t("ภาษาอังกฤษ")}</a>{form.id && <a href="#p-history">{t("ประวัติราคา")}</a>}
          </nav>
          <div className="editor-body">
          <section id="p-basic" className="panel">
          <h2>{t("ข้อมูลหลัก")}</h2>
          <div className="mh-field"><label className="mh-label" htmlFor="pn">{t("ชื่อสินค้า")}</label><input className="mh-input" id="pn" value={form.name} onChange={(e) => set("name", e.target.value)} required /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="ps">{t("slug (ที่อยู่หน้าสินค้า)")}</label><input className="mh-input" id="ps" value={form.slug} onChange={(e) => set("slug", e.target.value)} placeholder="moo-yo-garlic" required /><span className="mh-help">{form.id ? t("เปลี่ยนแล้วลิงก์เดิมของสินค้านี้จะใช้ไม่ได้") : t("ตั้งครั้งเดียว ใช้อักษรอังกฤษพิมพ์เล็กและขีดกลาง")}</span></div>
          <div className="mh-field"><label className="mh-label" htmlFor="pc">{t("หมวดหมู่")}</label><select className="mh-select" id="pc" value={form.category_slug} onChange={(e) => set("category_slug", e.target.value)}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}{c.is_active ? "" : t(" (ซ่อนอยู่)")}</option>)}</select></div>
          </section>
          <section id="p-photos" className="panel">
          <h2>{t("รูปภาพ")}</h2>

          <div className="mh-field">
            <span className="mh-label">{t("รูปสินค้า (")}{form.images?.length ?? 0}/10)</span>
            {form.id ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 16 }}>
                  {form.images?.map((im, idx, all) => (
                    <div key={im.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ position: "relative" }}>
                        <button type="button" onClick={() => setZoom(im.url)} aria-label={t("ดูรูปที่ {0} ขนาดใหญ่", idx + 1)}
                          style={{ display: "block", width: "100%", padding: 0, border: 0, background: "var(--surface-300)", borderRadius: 8, cursor: "zoom-in" }}>
                          <img src={im.url} alt={t("รูปที่ {0}", idx + 1)} style={{ width: "100%", aspectRatio: "1", objectFit: "contain", borderRadius: 8, display: "block" }} />
                        </button>
                        {idx === 0 && <span className="mh-badge" style={{ position: "absolute", top: 6, left: 6, fontSize: 11, padding: "0 8px" }}>{t("รูปหลัก")}</span>}
                      </div>
                      <div className="mh-row" style={{ gap: 4, justifyContent: "center", flexWrap: "nowrap" }}>
                        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("เลื่อนไปทางซ้าย")} disabled={idx === 0 || reorder.isPending}
                          onClick={() => { const ids = all.map((x) => x.id); [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]]; reorder.mutate(ids); }}>‹</button>
                        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("เลื่อนไปทางขวา")} disabled={idx === all.length - 1 || reorder.isPending}
                          onClick={() => { const ids = all.map((x) => x.id); [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]]; reorder.mutate(ids); }}>›</button>
                        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("ลบรูปที่ {0}", idx + 1)} disabled={removeImage.isPending}
                          onClick={() => removeImage.mutate(im.id)}>✕</button>
                      </div>
                    </div>
                  ))}
                  {(form.images?.length ?? 0) < 10 && (
                    <label htmlFor="pimg" className="drop" style={{ cursor: "pointer", minHeight: 104, alignContent: "center", padding: 8 }}>
                      <span className="bold" style={{ color: "var(--ink)" }}>{upload.isPending ? t("กำลังอัปโหลด…") : t("+ เพิ่มรูป")}</span>
                    </label>
                  )}
                </div>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" id="pimg" style={{ position: "absolute", left: -9999 }}
                  onChange={(e) => {
                    const room = 10 - (form.images?.length ?? 0);
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    if (files.length > room) setFormError(t("เพิ่มได้อีก {0} รูป (สูงสุด 10 รูปต่อสินค้า) ระบบจะอัปโหลดเฉพาะ {1} รูปแรก", room, room));
                    if (room > 0 && files.length > 0) upload.mutate({ id: form.id!, files: files.slice(0, room) });
                  }} />
                <span className="mh-help">{t("ลากเลือกได้หลายรูปพร้อมกัน รูปแรกคือรูปที่ลูกค้าเห็นในหน้าร้าน ลำดับเลื่อนด้วยปุ่ม ‹ ›. JPG, PNG หรือ WebP ไม่เกิน 5 MB ต่อรูป")}</span>
              </>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 16 }}>
                  {pending.map((f, idx) => (
                    <div key={`${f.name}-${idx}`} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ position: "relative" }}>
                        <img src={previews[idx]} alt={t("รูปที่ {0}", idx + 1)} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8, display: "block" }} />
                        {idx === 0 && <span className="mh-badge" style={{ position: "absolute", top: 6, left: 6, fontSize: 11, padding: "0 8px" }}>{t("รูปหลัก")}</span>}
                      </div>
                      <div className="mh-row" style={{ gap: 4, justifyContent: "center", flexWrap: "nowrap" }}>
                        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("เอารูปที่ {0} ออก", idx + 1)} onClick={() => setPending(pending.filter((_, j) => j !== idx))}>✕</button>
                      </div>
                    </div>
                  ))}
                  {pending.length < 10 && (
                    <label htmlFor="pimg-new" className="drop" style={{ cursor: "pointer", minHeight: 104, alignContent: "center", padding: 8 }}>
                      <span className="bold" style={{ color: "var(--ink)" }}>{t("+ เพิ่มรูป")}</span>
                    </label>
                  )}
                </div>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" id="pimg-new" style={{ position: "absolute", left: -9999 }}
                  onChange={(e) => {
                    const room = 10 - pending.length;
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    if (files.length > room) setFormError(t("เพิ่มได้อีก {0} รูป (สูงสุด 10 รูปต่อสินค้า)", room));
                    if (room > 0 && files.length > 0) setPending([...pending, ...files.slice(0, room)]);
                  }} />
                <span className="mh-help">{t("รูปจะถูกอัปโหลดเมื่อกดบันทึกสินค้า รูปแรกคือรูปหลัก")}</span>
              </>
            )}
            <ErrorNotice error={upload.error ?? removeImage.error ?? reorder.error} />
          </div>

          </section>
          <section id="p-sizes" className="panel">
          <h2>{t("ขนาดและราคา")}</h2>
          <div>
            <p className="mh-label" style={{ marginBottom: 8 }}>{t("ขนาดและราคา (ราคาปกติก่อนลด)")}</p>
            <div className="mh-tablewrap">
              <table className="mh-table">
                <thead><tr><th>{t("ขนาด##table")}</th><th>{t("ขนาด (อังกฤษ)")}</th><th>SKU</th><th className="r">{t("ราคา (บาท)")}</th><th className="r">{t("น้ำหนัก (กรัม)")}</th><th>{t("นับสต็อก##track")}</th><th /></tr></thead>
                <tbody>
                  {form.variants.map((v, i) => (
                    <tr key={i}>
                      <td><input className="mh-input" aria-label={t("ชื่อขนาด")} style={{ minWidth: 90 }} value={v.label} onChange={(e) => setVariant(i, { label: e.target.value })} /></td>
                      <td><input className="mh-input" aria-label={t("ชื่อขนาดภาษาอังกฤษ")} lang="en" maxLength={60} placeholder="Small" style={{ minWidth: 90 }} value={v.label_en} onChange={(e) => setVariant(i, { label_en: e.target.value })} /></td>
                      <td><input className="mh-input" aria-label="SKU" style={{ minWidth: 200 }} value={v.sku} disabled={v.existing} title={v.existing ? t("SKU ของขนาดที่มีอยู่แล้วแก้ไม่ได้ เพราะผูกกับคำสั่งซื้อและสต็อก") : undefined} onChange={(e) => setVariant(i, { sku: e.target.value })} /></td>
                      <td><input className="mh-input num" aria-label={t("ราคา")} style={{ minWidth: 90, textAlign: "right" }} inputMode="decimal" disabled={!canPrice || !canEdit} title={canPrice ? undefined : t("ต้องมีสิทธิ์แก้ราคา")} value={v.price} onChange={(e) => setVariant(i, { price: e.target.value })} /></td>
                      <td><input className="mh-input num" aria-label={t("น้ำหนัก")} style={{ minWidth: 90, textAlign: "right" }} inputMode="numeric" value={v.weight} onChange={(e) => setVariant(i, { weight: e.target.value })} /></td>
                      <td>{v.existing ? <span className="sm ink-muted">{v.track ? t("นับ##stock") : t("ไม่นับ##stock")}</span> : <input type="checkbox" aria-label={t("นับสต็อก##track")} checked={v.track} onChange={(e) => setVariant(i, { track: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--leaf)" }} />}</td>
                      <td><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={form.variants.length === 1} aria-label={t("ลบขนาด {0}", v.label)} onClick={() => set("variants", form.variants.filter((_, j) => j !== i))}>{t("ลบ")}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ marginTop: 8 }} onClick={() => set("variants", [...form.variants, blankVariant()])}>{t("เพิ่มขนาด")}</button>
            {form.variants.some((v) => !v.existing && !v.track) && <div className="notice notice--warn" style={{ marginTop: 8 }}><p>{t("ขนาดที่ไม่นับสต็อกจะขายได้ไม่จำกัด ใช้กับของที่ทำตามสั่งเท่านั้น")}</p></div>}
            <p className="xs ink-muted" style={{ marginTop: 8 }}>{t("น้ำหนักจะแสดงให้ลูกค้าเห็นในหน้าสินค้า ใส่ราคาปกติเสมอ ส่วนลดตั้งที่หน้า “โปรโมชัน” ขนาดที่ลบออกจะหยุดขาย แต่ไม่หายจากคำสั่งซื้อเก่า สต็อกจัดการที่หน้า “สต็อก”")}</p>
          </div>

          </section>
          <section id="p-shop" className="panel">
          <h2>{t("การแสดงหน้าร้าน")}</h2>
          <div className="form-grid">
            <div className="mh-field"><label className="mh-label" htmlFor="pb">{t("ป้าย")}</label><select className="mh-select" id="pb" value={form.badge} onChange={(e) => set("badge", e.target.value)}>{BADGES.map((b) => <option key={b.v} value={b.v}>{b.l}</option>)}</select></div>
            <div className="mh-field"><label className="mh-label" htmlFor="pso">{t("ลำดับการแสดง")}</label><input className="mh-input num" id="pso" inputMode="numeric" value={form.sort_order} onChange={(e) => set("sort_order", Math.max(0, parseInt(e.target.value || "0", 10) || 0))} /><span className="mh-help">{t("เลขน้อยแสดงก่อน")}</span></div>
          </div>
          <label className="mh-row" style={{ gap: 8 }}><input type="checkbox" checked={form.is_featured} onChange={(e) => set("is_featured", e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--leaf)" }} /> {t("แสดงในแถว “รสยอดนิยม” หน้าแรก")}</label>
          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="mh-label" style={{ marginBottom: 8 }}>{t("สีของยางรัด")}</legend>
            <div className="mh-chips">{BANDS.map((b) => <button type="button" key={b.v} className="mh-chip" aria-pressed={form.bands.includes(b.v)} onClick={() => set("bands", form.bands.includes(b.v) ? form.bands.filter((x) => x !== b.v) : [...form.bands, b.v])}>{b.l}</button>)}</div>
          </fieldset>
          </section>
          <section id="p-detail" className="panel">
          <h2>{t("รายละเอียดและการเก็บ")}</h2>
          <div className="mh-field"><label className="mh-label" htmlFor="psub">{t("คำบรรยายสั้น")}</label><input className="mh-input" id="psub" value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="pd">{t("รายละเอียด")}</label><textarea className="mh-textarea" id="pd" value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="pi">{t("ส่วนผสม")}</label><textarea className="mh-textarea" id="pi" maxLength={2000} value={form.ingredients} onChange={(e) => set("ingredients", e.target.value)} /><span className="mh-help">{t("แสดงในหน้าสินค้า ถ้าเว้นว่างจะไม่แสดงหัวข้อนี้")}</span></div>
          <div className="form-grid">
            <div className="mh-field"><label className="mh-label" htmlFor="pf">{t("เลข อย.")}</label><input className="mh-input" id="pf" value={form.fda_number} onChange={(e) => set("fda_number", e.target.value)} /></div>
            <div className="mh-field"><label className="mh-label" htmlFor="pst">{t("การเก็บรักษา")}</label><input className="mh-input" id="pst" value={form.storage_note} onChange={(e) => set("storage_note", e.target.value)} /></div>
            <div className="mh-field"><label className="mh-label" htmlFor="psl">{t("ขายได้กี่วันหลังผลิต (ถ้าต้องติดตาม)")}</label><input className="mh-input num" id="psl" type="number" min={1} max={3650} value={form.shelf_life_days ?? ""} onChange={(e) => set("shelf_life_days", e.target.value ? Math.max(1, parseInt(e.target.value, 10) || 1) : null)} /><span className="mh-help">{t("ใส่แล้วทุกครั้งที่รับของต้องระบุวันหมดอายุ และระบบจะเตือนก่อนหมด เว้นว่างถ้าไม่ติดตาม")}</span></div>
          </div>

          </section>
          <section id="p-english" className="panel">
          <h2>{t("ภาษาอังกฤษ")}</h2>
          <p className="sm ink-muted">{t("ลูกค้าที่เลือก EN บนหน้าร้านจะเห็นข้อความนี้ ช่องที่เว้นว่างจะแสดงภาษาไทยแทน ชื่อขนาดภาษาอังกฤษอยู่ในตารางขนาดและราคา")}</p>
          <div className="mh-field"><label className="mh-label" htmlFor="pen">{t("ชื่อสินค้า (อังกฤษ)")}</label><input className="mh-input" id="pen" lang="en" maxLength={150} value={form.name_en} onChange={(e) => set("name_en", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="psuben">{t("คำบรรยายสั้น (อังกฤษ)")}</label><input className="mh-input" id="psuben" lang="en" maxLength={150} value={form.subtitle_en} onChange={(e) => set("subtitle_en", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="pden">{t("รายละเอียด (อังกฤษ)")}</label><textarea className="mh-textarea" id="pden" lang="en" value={form.description_en} onChange={(e) => set("description_en", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="pien">{t("ส่วนผสม (อังกฤษ)")}</label><textarea className="mh-textarea" id="pien" lang="en" maxLength={2000} value={form.ingredients_en} onChange={(e) => set("ingredients_en", e.target.value)} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="psten">{t("การเก็บรักษา (อังกฤษ)")}</label><input className="mh-input" id="psten" lang="en" maxLength={200} value={form.storage_note_en} onChange={(e) => set("storage_note_en", e.target.value)} /></div>
          </section>
          {form.id && <section id="p-history" className="panel"><h2>{t("ประวัติราคา")}</h2><PriceHistory productId={form.id} /></section>}
          </div>
          </div>
          </fieldset>
          {formError && <div className="notice notice--warn" role="alert"><p>{formError}</p></div>}
          <div className="action-bar">
            <span className="grow">{canEdit ? t("บันทึกแล้วจะแสดงตามที่ตั้งไว้ทันที") : t("ดูอย่างเดียว")}</span>
            <button type="button" className="mh-btn mh-btn--secondary" onClick={close}>{t("ยกเลิก")}</button>
            {canEdit && <BusyButton busy={save.isPending}>{t("บันทึก")}</BusyButton>}
          </div>
        </form>
      </div>
      {zoom && createPortal(
        <div role="dialog" aria-modal="true" aria-label={t("รูปสินค้า")} onClick={() => setZoom(null)}
          style={{ position: "fixed", inset: 0, zIndex: 50, background: "#1f1d18", display: "grid", placeItems: "center", padding: 16 }}>
          <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setZoom(null)}
            style={{ position: "absolute", top: 16, right: 16, background: "var(--surface-200)" }}>{t("ปิด")}</button>
          <img src={zoom} alt="" onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "100%", maxHeight: "90vh", objectFit: "contain", borderRadius: 8, background: "#fff" }} />
        </div>,
        document.body,
      )}
    </>
  );
}

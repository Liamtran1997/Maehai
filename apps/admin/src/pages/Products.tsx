import { Perm, discountText } from "@maehai/api-client";
import { LogMark, formatTHB } from "@maehai/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { KEY, useRefresh } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap, type AdminProduct } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ProductEditor } from "./products/ProductEditor";
import { blank, fromProduct, gaps, toPayload, type Form } from "./products/form";
import { t, lang } from "../i18n";

const STATUS = [{ v: "", l: t("ทุกสถานะ") }, { v: "on", l: t("แสดงบนร้าน") }, { v: "off", l: t("ซ่อนอยู่") }, { v: "featured", l: t("แสดงหน้าแรก") }, { v: "noimage", l: t("ยังไม่มีรูป") }, { v: "promo", l: t("มีโปรโมชัน") }];

function priceRange(p: AdminProduct) {
  const prices = p.variants.map((v) => v.price_satang);
  if (!prices.length) return "—";
  const lo = Math.min(...prices), hi = Math.max(...prices), f = (n: number) => formatTHB(n, { hideZeroSatang: true });
  return lo === hi ? f(lo) : t("{0} ถึง {1}", f(lo), f(hi));
}

export function Products() {
  const reload = useRefresh();
  const { can } = useAuth();
  const canEdit = can(Perm.CATALOG_EDIT);
  const canPrice = can(Perm.PRICING_MANAGE);
  const products = useQuery({ queryKey: [KEY.products], queryFn: async () => unwrap(await api.GET("/api/admin/catalog/products")) });
  const cats = useQuery({ queryKey: [KEY.categories], queryFn: async () => unwrap(await api.GET("/api/admin/catalog/categories")) });
  // The product being edited, or null for the list.
  const [editing, setEditing] = useState<Form | null>(null);
  // The editor replaces the list, so it starts at its own top. Closing it goes back to where the list was.
  const listAt = useRef(0);
  const edit = (form: Form) => { listAt.current = window.scrollY; setEditing(form); };
  useLayoutEffect(() => { window.scrollTo(0, editing ? 0 : listAt.current); }, [!editing]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const refresh = () => reload(KEY.products);

  const shown = useMemo(() => (products.data ?? []).filter((p) => {
    if (q && !`${p.name} ${p.name_en} ${p.slug}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (cat && p.category.slug !== cat) return false;
    return status === "" || (status === "on" && p.is_active) || (status === "off" && !p.is_active)
      || (status === "featured" && p.is_featured) || (status === "noimage" && !p.image_url) || (status === "promo" && !!p.discount);
  }), [products.data, q, cat, status]);

  const toggle = useMutation({
    mutationFn: async (p: AdminProduct) => {
      const body = toPayload({ ...fromProduct(p), is_active: !p.is_active });
      if (typeof body === "string") throw new Error(body);
      return unwrap(await api.PUT("/api/admin/catalog/products/{product_id}", { params: { path: { product_id: p.id } }, body }));
    },
    onSuccess: refresh,
  });

  if (editing) return <ProductEditor initial={editing} categories={cats.data ?? []} onClose={() => setEditing(null)} />;

  return (
    <>
      <div className="page-head">
        <div><h1>{t("สินค้า")}</h1><p>{products.data?.length ?? 0} {t("รายการ · แก้ราคาปกติที่นี่ ส่วนลดตั้งที่โปรโมชัน")}</p></div>
        <div className="actions">
          <Link className="mh-btn mh-btn--secondary mh-btn--sm" to="/categories">{t("จัดการหมวดหมู่")}</Link>
          <Link className="mh-btn mh-btn--secondary mh-btn--sm" to="/promotions">{t("โปรโมชัน")}</Link>
          {canEdit && canPrice && <button className="mh-btn mh-btn--primary mh-btn--sm" onClick={() => edit(blank(cats.data?.[0]?.slug ?? ""))}>{t("เพิ่มสินค้า")}</button>}
        </div>
      </div>
      <div className="seg" role="group" aria-label={t("กรองตามสถานะ")} style={{ alignSelf: "flex-start" }}>
        {STATUS.map((s) => <button key={s.v} type="button" aria-pressed={status === s.v} onClick={() => setStatus(s.v)}>{s.l}</button>)}
      </div>
      <div className="toolbar">
        <div className="searchbox">
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <label htmlFor="pq" style={{ position: "absolute", left: -9999 }}>{t("ค้นหาสินค้า")}</label>
          <input className="mh-input" id="pq" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาชื่อ หรือ slug")} />
        </div>
        <select className="mh-select" style={{ width: "auto" }} aria-label={t("หมวดหมู่")} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{t("ทุกหมวดหมู่")}</option>{cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <span className="sm ink-muted">{shown.length} {t("จาก")} {products.data?.length ?? 0} {t("รายการ##count")}</span>
      </div>
      <ErrorNotice error={products.error ?? toggle.error} />

      <div className="cols" style={{ alignItems: "start" }}>
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead><tr><th>{t("สินค้า")}</th><th>{t("หมวดหมู่")}</th><th className="r">{t("ราคา (ก่อนลด)")}</th><th>{t("แสดงบนร้าน")}</th><th><span style={{ position: "absolute", left: -9999 }}>{t("แก้ไข")}</span></th></tr></thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="name">
                      <span className="thumb-s">{p.image_url ? <img src={p.image_url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 6 }} /> : <LogMark />}</span>
                      <span><span className="bold">{p.name}</span><br />
                        <span className="xs ink-muted">{p.variants.length} {t("ขนาด")}{p.is_featured && t(" · หน้าแรก")}{!p.image_url && t(" · ไม่มีรูป")}</span>
                        {p.discount && <><br /><span className="mh-status mh-status--cancel" data-glyph="%" style={{ fontSize: 12 }}>{discountText(p.discount, lang)}</span></>}
                      </span>
                    </div>
                  </td>
                  <td>{p.category.name}</td>
                  <td className="r">{priceRange(p)}</td>
                  <td><button className="mh-chip" style={{ minHeight: 32 }} aria-pressed={p.is_active} disabled={toggle.isPending || !canEdit} onClick={() => { const g = gaps(fromProduct(p)); if (!p.is_active && (g.photo || g.stock)) edit(fromProduct(p)); else toggle.mutate(p); }}>{p.is_active ? t("แสดง##state") : t("ซ่อน")}</button></td>
                  <td><button className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("{0}สินค้า {1}", canEdit ? t("แก้ไข") : t("ดู"), p.name)} onClick={() => edit(fromProduct(p))}>{canEdit ? t("แก้ไข") : t("ดู")}</button></td>
                </tr>
              ))}
              {products.data && shown.length === 0 && <tr><td colSpan={5} className="ink-muted">{t("ไม่พบสินค้าตามที่กรอง")}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

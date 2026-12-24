import { Perm } from "@maehai/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BusyButton } from "../components/BusyButton";
import { KEY, useRefresh } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap, uploadFile, type Campaign, type CampaignIn } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fromLocalInput, toLocalInput } from "../lib/datetime";
import { toast } from "../lib/toast";
import { useUnsaved } from "../lib/unsaved";
import { t, label } from "../i18n";

/** Where the shop lives. In production it is the same site; in development the shop runs on its own port. */
const SHOP_URL = import.meta.env.VITE_SHOP_URL ?? "/";

const THEMES = [
  { v: "default", l: t("ปกติ"), c: "#1f6b43" },
  { v: "candle_festival", l: t("แห่เทียนพรรษา"), c: "#9a4a10" },
  { v: "songkran", l: t("สงกรานต์"), c: "#0b5d82" },
  { v: "new_year", l: t("ปีใหม่"), c: "#8a6d1d" },
];
const HERO = [
  { v: "none", l: t("ใช้แบบปกติ") },
  { v: "image", l: t("รูปภาพ") },
  { v: "animation", l: t("ภาพเคลื่อนไหว (GIF)") },
  { v: "video", l: t("วิดีโอ") },
];
type Form = Omit<CampaignIn, "starts_at" | "ends_at"> & { starts_at: string; ends_at: string };

const blank = (): Form => {
  const start = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  const end = new Date(start.getTime() + 7 * 24 * 3600 * 1000);
  return {
    name: "", theme: "default", accent_color: "", decorations: true,
    starts_at: toLocalInput(start.toISOString()), ends_at: toLocalInput(end.toISOString()),
    hero_kind: "none", hero_title: "", hero_title_en: "", hero_subtitle: "", hero_subtitle_en: "", hero_cta_label: "", hero_cta_label_en: "", hero_cta_url: "",
    bar_enabled: false, bar_text: "", bar_text_en: "", bar_url: "", collection_title: "", collection_title_en: "", product_ids: [],
  };
};

const fromCampaign = (c: Campaign): Form => ({
  name: c.name, theme: c.theme, accent_color: c.accent_color, decorations: c.decorations,
  starts_at: toLocalInput(c.starts_at), ends_at: toLocalInput(c.ends_at),
  hero_kind: c.hero_kind, hero_title: c.hero_title, hero_title_en: c.hero_title_en, hero_subtitle: c.hero_subtitle, hero_subtitle_en: c.hero_subtitle_en,
  hero_cta_label: c.hero_cta_label, hero_cta_label_en: c.hero_cta_label_en, hero_cta_url: c.hero_cta_url,
  bar_enabled: c.bar_enabled, bar_text: c.bar_text, bar_text_en: c.bar_text_en, bar_url: c.bar_url, collection_title: c.collection_title, collection_title_en: c.collection_title_en,
  product_ids: c.products.map((p) => p.id),
});

function toBody(f: Form): CampaignIn {
  return { ...f, starts_at: (fromLocalInput(f.starts_at) ?? ""), ends_at: (fromLocalInput(f.ends_at) ?? ""), accent_color: f.accent_color.trim() };
}

export function CampaignEditor() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const qc = useQueryClient();
  const reload = useRefresh();
  const { can } = useAuth();
  const canPublish = can(Perm.CAMPAIGNS_PUBLISH);

  const existing = useQuery({
    queryKey: [KEY.campaign, id], enabled: !isNew,
    queryFn: async () => unwrap(await api.GET("/api/admin/campaigns/{campaign_id}", { params: { path: { campaign_id: Number(id) } } })),
  });
  const products = useQuery({ queryKey: [KEY.products], queryFn: async () => unwrap(await api.GET("/api/admin/catalog/products")) });

  return (
    <Editor
      key={existing.data?.id ?? "new"}
      campaign={existing.data ?? null}
      loading={!isNew && !existing.data}
      loadError={existing.error}
      products={products.data ?? []}
      canPublish={canPublish}
      onSaved={(c) => {
        qc.setQueryData([KEY.campaign, String(c.id)], c);
        reload(KEY.campaigns);
        if (isNew) { toast(t("บันทึกร่างแล้ว")); nav(`/campaigns/${c.id}`, { replace: true }); }      // the page starts again, so its own notice is gone
      }}
      onLeave={() => nav("/campaigns")}
    />
  );
}

function Editor({ campaign, loading, loadError, products, canPublish, onSaved, onLeave }: {
  campaign: Campaign | null; loading: boolean; loadError: unknown; products: { id: number; name: string }[];
  canPublish: boolean; onSaved: (c: Campaign) => void; onLeave: () => void;
}) {
  const [f, setF] = useState<Form>(() => (campaign ? fromCampaign(campaign) : blank()));
  const [current, setCurrent] = useState<Campaign | null>(campaign);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const readOnly = !!current && current.status !== "draft";
  const isLiveOrScheduled = current?.status === "live" || current?.status === "scheduled";

  const [saved, setSaved] = useState(() => JSON.stringify(f));
  const sent = useRef(saved);
  const leave = useUnsaved(!readOnly && JSON.stringify(f) !== saved);
  /** An upload is stored at once and may change the kind of header with it. */
  const uploaded = (c: Campaign) => { const hero_kind = c.hero_kind as Form["hero_kind"]; set("hero_kind", hero_kind); setSaved((x) => JSON.stringify({ ...JSON.parse(x), hero_kind })); };

  const save = useMutation({ meta: { done: false },
    mutationFn: async () => {
      const body = toBody(f);
      sent.current = JSON.stringify(f);
      if (current) return unwrap(await api.PUT("/api/admin/campaigns/{campaign_id}", { params: { path: { campaign_id: current.id } }, body }));
      return unwrap(await api.POST("/api/admin/campaigns", { body }));
    },
    onSuccess: (c) => { setCurrent(c); setSaved(sent.current); setNotice(t("บันทึกร่างแล้ว")); leave(() => onSaved(c)); },
  });
  const publish = useMutation({ meta: { done: false },
    mutationFn: async () => {
      const saved = await save.mutateAsync();
      return unwrap(await api.POST("/api/admin/campaigns/{campaign_id}/publish", { params: { path: { campaign_id: saved.id } } }));
    },
    onSuccess: (c) => { setCurrent(c); setNotice(t("เผยแพร่แล้ว · {0}", label("CampaignStatus", c.status))); onSaved(c); },
  });
  const remove = useMutation({ meta: { done: t("ลบแล้ว") },
    mutationFn: async () => unwrap(await api.DELETE("/api/admin/campaigns/{campaign_id}", { params: { path: { campaign_id: current!.id } } })),
    onSuccess: () => leave(onLeave),
  });
  const upload = useMutation({ meta: { done: false },
    mutationFn: async (file: File) => {
      const saved = current ?? (await save.mutateAsync());
      return uploadFile<Campaign>(`/api/admin/campaigns/${saved.id}/hero`, "image", file);
    },
    onSuccess: (c) => {
      setCurrent(c); uploaded(c); setNotice(t("อัปโหลดส่วนหัวแล้ว")); onSaved(c);
    },
  });
  /** Video and poster uploads: each goes to its own endpoint, and the result becomes the current campaign. */
  const media = useMutation({ meta: { done: false },
    mutationFn: async ({ path, field, file }: { path: (id: number) => string; field: string; file: File }) => {
      const saved = current ?? (await save.mutateAsync());
      return uploadFile<Campaign>(path(saved.id), field, file);
    },
    onSuccess: (c) => { setCurrent(c); uploaded(c); setNotice(t("อัปโหลดแล้ว")); onSaved(c); },
  });
  const previewMutation = useMutation({ meta: { done: false },
    mutationFn: async () => {
      const saved = current ?? (await save.mutateAsync());
      return unwrap(await api.POST("/api/admin/campaigns/{campaign_id}/preview-token", { params: { path: { campaign_id: saved.id } } }));
    },
    onSuccess: ({ token }) => { setPreview(`${SHOP_URL.replace(/\/$/, "")}/?preview=${token}`); },
  });

  const onSubmit = (e: FormEvent) => { e.preventDefault(); setNotice(null); save.mutate(); };
  const toggleProduct = (pid: number) => set("product_ids", f.product_ids.includes(pid) ? f.product_ids.filter((x) => x !== pid) : [...f.product_ids, pid]);
  const error = save.error ?? publish.error ?? remove.error ?? upload.error ?? media.error ?? previewMutation.error ?? loadError;

  if (loading) return <p className="ink-muted">{t("กำลังโหลด…")}</p>;
  return (
    <form className="product-editor" onSubmit={onSubmit}>
      <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><Link to="/campaigns">{t("แคมเปญ")}</Link><span aria-hidden="true"> › </span><span>{current ? current.name : t("สร้างแคมเปญ")}</span></nav>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <h1>{current ? current.name : t("สร้างแคมเปญใหม่")}</h1>
            {current && <span className="mh-status mh-status--wait" data-glyph="○">{label("CampaignStatus", current.status)}</span>}
          </div>
          <p>{readOnly ? t("แคมเปญนี้เผยแพร่แล้ว แก้ได้เฉพาะเมื่อมีสิทธิ์เผยแพร่") : t("ลูกค้ายังไม่เห็นจนกว่าจะกดเผยแพร่")}</p>
        </div>
      </div>

      {isLiveOrScheduled && canPublish && <div className="notice notice--info" role="status"><p>{t("แคมเปญนี้ถูกเผยแพร่แล้ว การบันทึกจะเปลี่ยนหน้าร้านทันที")}</p></div>}
      {notice && <div className="notice notice--ok" role="status"><p>{notice}</p></div>}
      {preview && <div className="notice notice--info" role="status"><p>{t("เปิดหน้าตัวอย่างแล้ว")} <a href={preview} target="_blank" rel="noreferrer">{t("เปิดอีกครั้ง")}</a> {t("ลิงก์ใช้ได้ 30 นาที")}</p></div>}
      <ErrorNotice error={error} />

      <div className="editor-grid">
        <nav className="sectionnav" aria-label={t("หัวข้อในหน้านี้")}>
          <a href="#c-basic">{t("ข้อมูลหลัก")}</a><a href="#c-look">{t("หน้าตา")}</a><a href="#c-hero">{t("ส่วนหัว")}</a><a href="#c-bar">{t("แถบประกาศ")}</a><a href="#c-products">{t("สินค้าของเทศกาล")}</a>
        </nav>
        <fieldset disabled={readOnly && !canPublish} style={{ border: 0, margin: 0, padding: 0, display: "contents" }}>
        <div className="editor-body">
          <section id="c-basic" className="panel">
            <h2>{t("ข้อมูลหลัก")}</h2>
            <div className="mh-field"><label className="mh-label" htmlFor="cn">{t("ชื่อแคมเปญ (ลูกค้าไม่เห็น)")}</label><input className="mh-input" id="cn" value={f.name} onChange={(e) => set("name", e.target.value)} required /></div>
            <div className="form-grid">
              <div className="mh-field"><label className="mh-label" htmlFor="cs">{t("เริ่ม (เวลาไทย)")}</label><input className="mh-input" id="cs" type="datetime-local" value={f.starts_at} onChange={(e) => set("starts_at", e.target.value)} required /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="ce">{t("จบ (เวลาไทย)")}</label><input className="mh-input" id="ce" type="datetime-local" value={f.ends_at} onChange={(e) => set("ends_at", e.target.value)} required /></div>
            </div>
          </section>

          <section id="c-look" className="panel">
            <h2>{t("หน้าตา")}</h2>
            <p className="small muted" style={{ margin: 0 }}>{t("เปลี่ยนเฉพาะหน้าแรก ส่วนตะกร้า ชำระเงิน และ PromptPay คงสีประจำร้านเสมอ")}</p>
            <div role="radiogroup" aria-label={t("ธีม")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
              {THEMES.map((t) => (
                <button key={t.v} type="button" role="radio" aria-checked={f.theme === t.v} onClick={() => set("theme", t.v)}
                  style={{ textAlign: "left", padding: 10, borderRadius: 12, cursor: "pointer", background: "var(--surface-200)", border: f.theme === t.v ? "2px solid var(--leaf)" : "1.5px solid var(--line)", font: "inherit", color: "var(--ink)" }}>
                  <span aria-hidden="true" style={{ display: "block", height: 48, borderRadius: 8, background: t.c }} />
                  <b style={{ display: "block", marginTop: 8, fontSize: 14 }}>{t.l}</b>
                </button>
              ))}
            </div>
            <div className="form-grid">
              <div className="mh-field">
                <label className="mh-label" htmlFor="ca">{t("สีหลัก (เว้นว่าง = ใช้สีของธีม)")}</label>
                <input className="mh-input" id="ca" placeholder="#9A4A10" value={f.accent_color} onChange={(e) => set("accent_color", e.target.value)} style={{ maxWidth: 160 }} />
                <span className="mh-help">{t("ต้องอ่านตัวอักษรขาวได้ชัด (อัตราส่วนความต่างอย่างน้อย 4.5 : 1)")}</span>
              </div>
              <label className="mh-row" style={{ gap: 10, alignItems: "flex-start", paddingTop: 24 }}>
                <input type="checkbox" checked={f.decorations} onChange={(e) => set("decorations", e.target.checked)} style={{ width: 24, height: 24, accentColor: "var(--leaf)" }} />
                <span><b style={{ fontSize: 14 }}>{t("ลายตกแต่ง")}</b><br /><span className="small muted">{t("ลายจาง ๆ ที่มุมส่วนหัว ไม่ขยับ")}</span></span>
              </label>
            </div>
          </section>

          <section id="c-hero" className="panel">
            <h2>{t("ส่วนหัวหน้าแรก")}</h2>
            <div className="mh-chips" role="radiogroup" aria-label={t("ชนิดส่วนหัว")}>
              {HERO.map((h) => <button key={h.v} type="button" role="radio" className="mh-chip" aria-checked={f.hero_kind === h.v} aria-pressed={f.hero_kind === h.v} onClick={() => set("hero_kind", h.v as Form["hero_kind"])}>{h.l}</button>)}
            </div>
            {(f.hero_kind === "image" || f.hero_kind === "animation") && (
              <div className="mh-field">
                <span className="mh-label">{f.hero_kind === "animation" ? t("ไฟล์ GIF หรือ WebP แบบเคลื่อนไหว (ไม่เกิน 8 MB)") : t("ไฟล์รูป JPG, PNG หรือ WebP (ไม่เกิน 8 MB)")}</span>
                {current?.hero_image_url && (
                  <img src={current.hero_image_url} alt={t("ส่วนหัวปัจจุบัน")} style={{ width: "100%", maxWidth: 480, aspectRatio: "16 / 7", objectFit: "cover", borderRadius: 12, border: "1px solid var(--line)" }} />
                )}
                <input type="file" accept={f.hero_kind === "animation" ? "image/gif,image/webp" : "image/jpeg,image/png,image/webp"} aria-label={t("เลือกไฟล์ส่วนหัว")}
                  disabled={upload.isPending || readOnly} onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ""; }} />
                {upload.isPending && <span className="mh-help">{t("กำลังอัปโหลด…")}</span>}
                {!current?.hero_image_url && <span className="mh-help" style={{ color: "var(--danger)" }}>{t("ต้องมีไฟล์ส่วนหัวก่อนเผยแพร่")}</span>}
              </div>
            )}
            {f.hero_kind === "video" && (
              <div className="mh-field">
                <span className="mh-label">{t("วิดีโอ MP4 หรือ WebM (ไม่เกิน 25 MB) เล่นเองแบบไม่มีเสียงและวนซ้ำ")}</span>
                {current?.hero_video_url && (
                  <video src={current.hero_video_url} poster={current.hero_poster_url ?? undefined} muted loop playsInline controls aria-label={t("วิดีโอส่วนหัวปัจจุบัน")}
                    style={{ width: "100%", maxWidth: 480, aspectRatio: "16 / 7", objectFit: "cover", borderRadius: 12, border: "1px solid var(--line)", background: "#000" }} />
                )}
                <input type="file" accept="video/mp4,video/webm" aria-label={t("เลือกไฟล์วิดีโอ")} disabled={media.isPending || readOnly}
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) media.mutate({ path: (id) => `/api/admin/campaigns/${id}/hero-video`, field: "video", file }); e.target.value = ""; }} />
                <span className="mh-label" style={{ marginTop: 8 }}>{t("วิดีโอแนวตั้งสำหรับมือถือ (ไม่บังคับ)")}</span>
                {current?.hero_video_mobile_url && <span className="small muted">{t("มีไฟล์สำหรับมือถือแล้ว")}</span>}
                <input type="file" accept="video/mp4,video/webm" aria-label={t("เลือกวิดีโอสำหรับมือถือ")} disabled={media.isPending || readOnly}
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) media.mutate({ path: (id) => `/api/admin/campaigns/${id}/hero-video-mobile`, field: "video", file }); e.target.value = ""; }} />
                <span className="mh-label" style={{ marginTop: 8 }}>{t("ภาพปกของวิดีโอ (JPG, PNG หรือ WebP)")}</span>
                {current?.hero_poster_url && <img src={current.hero_poster_url} alt={t("ภาพปกปัจจุบัน")} style={{ width: 160, aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 8 }} />}
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={t("เลือกภาพปกของวิดีโอ")} disabled={media.isPending || readOnly}
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) media.mutate({ path: (id) => `/api/admin/campaigns/${id}/hero-poster`, field: "image", file }); e.target.value = ""; }} />
                {media.isPending && <span className="mh-help">{t("กำลังอัปโหลด…")}</span>}
                {!current?.hero_video_url && <span className="mh-help" style={{ color: "var(--danger)" }}>{t("ต้องมีไฟล์วิดีโอก่อนเผยแพร่")}</span>}
                {!current?.hero_poster_url && <span className="mh-help" style={{ color: "var(--danger)" }}>{t("ต้องมีภาพปกก่อนเผยแพร่")}</span>}
              </div>
            )}
            <div className="form-grid">
              <div className="mh-field"><label className="mh-label" htmlFor="ht">{t("หัวข้อ")}</label><input className="mh-input" id="ht" value={f.hero_title} onChange={(e) => set("hero_title", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hte">{t("หัวข้อ (อังกฤษ)")}</label><input className="mh-input" id="hte" lang="en" maxLength={80} value={f.hero_title_en} onChange={(e) => set("hero_title_en", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hs">{t("ข้อความรอง")}</label><input className="mh-input" id="hs" value={f.hero_subtitle} onChange={(e) => set("hero_subtitle", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hse">{t("ข้อความรอง (อังกฤษ)")}</label><input className="mh-input" id="hse" lang="en" maxLength={160} value={f.hero_subtitle_en} onChange={(e) => set("hero_subtitle_en", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hl">{t("ปุ่ม: ข้อความ")}</label><input className="mh-input" id="hl" value={f.hero_cta_label} onChange={(e) => set("hero_cta_label", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hle">{t("ปุ่ม: ข้อความ (อังกฤษ)")}</label><input className="mh-input" id="hle" lang="en" maxLength={40} value={f.hero_cta_label_en} onChange={(e) => set("hero_cta_label_en", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="hu">{t("ปุ่ม: ลิงก์")}</label><input className="mh-input" id="hu" placeholder={t("/ หรือ https://…")} value={f.hero_cta_url} onChange={(e) => set("hero_cta_url", e.target.value)} /></div>
            </div>
          </section>

          <section id="c-bar" className="panel">
            <div className="panel-head"><h2>{t("แถบประกาศ")}</h2>
              <label className="mh-row" style={{ marginLeft: "auto", gap: 8, fontSize: 14 }}>
                <input type="checkbox" checked={f.bar_enabled} onChange={(e) => set("bar_enabled", e.target.checked)} style={{ width: 24, height: 24, accentColor: "var(--leaf)" }} />{t("แสดง")}
              </label>
            </div>
            <div className="form-grid">
              <div className="mh-field"><label className="mh-label" htmlFor="bt">{t("ข้อความ (ไม่เกิน 80 ตัวอักษร)")}</label><input className="mh-input" id="bt" maxLength={80} value={f.bar_text} onChange={(e) => set("bar_text", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="bte">{t("ข้อความ (อังกฤษ)")}</label><input className="mh-input" id="bte" lang="en" maxLength={80} value={f.bar_text_en} onChange={(e) => set("bar_text_en", e.target.value)} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="bu">{t("ลิงก์ (ถ้ามี)")}</label><input className="mh-input" id="bu" value={f.bar_url} onChange={(e) => set("bar_url", e.target.value)} /></div>
            </div>
          </section>

          <section id="c-products" className="panel">
            <h2>{t("สินค้าของเทศกาล")}</h2>
            <div className="mh-field"><label className="mh-label" htmlFor="cc">{t("ชื่อหมวดบนหน้าแรก")}</label><input className="mh-input" id="cc" value={f.collection_title} onChange={(e) => set("collection_title", e.target.value)} /></div>
            <div className="mh-field"><label className="mh-label" htmlFor="cce">{t("ชื่อหมวดบนหน้าแรก (อังกฤษ)")}</label><input className="mh-input" id="cce" lang="en" maxLength={80} value={f.collection_title_en} onChange={(e) => set("collection_title_en", e.target.value)} /></div>
            <div className="mh-chips" role="group" aria-label={t("เลือกสินค้า")}>
              {products.map((p) => (
                <button key={p.id} type="button" className="mh-chip" aria-pressed={f.product_ids.includes(p.id)} onClick={() => toggleProduct(p.id)}>{p.name}</button>
              ))}
            </div>
            <span className="mh-help">{t("เลือกแล้ว")} {f.product_ids.length} {t("รายการ ลูกค้าจะเห็นตามลำดับที่เลือก")}</span>
          </section>
        </div>
        </fieldset>
      </div>

      <div className="action-bar action-bar--wrap">
        <span className="grow">{current ? t("บันทึกร่างไม่กระทบหน้าร้าน") : t("บันทึกร่างก่อน จึงจะอัปโหลดส่วนหัวและเผยแพร่ได้")}</span>
        <button type="button" className="mh-btn mh-btn--secondary" onClick={onLeave}>{t("กลับ")}</button>
        {current?.status === "draft" && <button type="button" className="mh-btn mh-btn--secondary" style={{ color: "var(--danger)" }} disabled={remove.isPending}
          onClick={() => { if (window.confirm(t("ลบร่างนี้ใช่หรือไม่"))) remove.mutate(); }}>{t("ลบร่าง")}</button>}
        <button type="button" className="mh-btn mh-btn--secondary" disabled={previewMutation.isPending} onClick={() => previewMutation.mutate()}>{t("ดูตัวอย่าง")}</button>
        <BusyButton busy={save.isPending} look="secondary" disabled={(readOnly && !canPublish)}>{t("บันทึกร่าง")}</BusyButton>
        {canPublish && current?.status === "draft" && <BusyButton busy={publish.isPending} busyText={t("กำลังเผยแพร่…")} type="button" onClick={() => publish.mutate()}>{t("เผยแพร่")}</BusyButton>}
      </div>
    </form>
  );
}

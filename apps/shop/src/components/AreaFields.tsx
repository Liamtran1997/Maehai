"use client";
import { Combobox, useAreas, type AreaSource, type ComboOption } from "@maehai/ui";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import type { Draft, FieldErrors } from "../lib/checkout";
import { api } from "../lib/client-api";

const loaded = <T,>(data: T | undefined): T => { if (!data) throw new Error(); return data; };
const SOURCE: AreaSource = {
  provinces: async () => loaded((await api.GET("/api/shipping/areas")).data),
  districts: async (province_code) => loaded((await api.GET("/api/shipping/areas/{province_code}", { params: { path: { province_code } } })).data),
};

/** Province, district, subdistrict and postal code of the delivery address. */
export function AreaFields({ form, errors, onChange }: { form: Draft; errors: FieldErrors; onChange: (part: Partial<Draft>) => void }) {
  const lang = useLang();
  const u = ui(lang);
  const t = u.checkout;
  const typing = form.unlisted === "1";
  const a = useAreas(form, onChange, SOURCE, lang, !typing);

  const wrap = (k: "province" | "district" | "subdistrict" | "postal_code", text: string, input: React.ReactNode) => (
    <div className={`mh-field${errors[k] ? " mh-field--error" : ""}`}>
      <label className="mh-label" htmlFor={k}>{text}</label>
      {input}
      {errors[k] && <span className="mh-help" id={`${k}-error`} role="alert">{errors[k]}</span>}
    </div>
  );
  const choose = (k: "province" | "district" | "subdistrict", options: ComboOption[], pick: (v: string) => void, first: string) => typing ? (
    <input className="mh-input" id={k} name={k} maxLength={80} value={form[k]} onChange={(e) => onChange({ [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `${k}-error` : undefined} />
  ) : (
    <Combobox id={k} options={options} value={form[k]} onChange={pick} none={t.areaNone} disabled={options.length === 0} placeholder={options.length ? t.areaChoose : first}
      invalid={!!errors[k]} describedBy={errors[k] ? `${k}-error` : undefined} />
  );
  const wrong = errors.postal_code ? { "aria-invalid": true, "aria-describedby": "postal_code-error" } : {};
  return (
    <>
      {a.failed && !typing && <div className="notice notice--warn" role="alert"><p>{t.areaFailed} <button type="button" className="linklike" onClick={a.retry}>{u.error.retry}</button></p></div>}
      <div className="form-grid">
        {wrap("province", t.province, choose("province", a.provinces, a.pickProvince, ""))}
        {wrap("district", t.district, choose("district", a.districts, a.pickDistrict, form.province ? "" : t.areaProvinceFirst))}
        {wrap("subdistrict", t.subdistrict, choose("subdistrict", a.subdistricts, a.pickSubdistrict, form.district ? "" : t.areaDistrictFirst))}
        {wrap("postal_code", t.postal, !typing && a.postalCodes.length > 1 ? (
          <select className="mh-select" id="postal_code" name="postal_code" value={form.postal_code} onChange={(e) => onChange({ postal_code: e.target.value })} {...wrong}>
            <option value="">{t.postalChoose}</option>
            {a.postalCodes.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.where}</option>)}
          </select>
        ) : (
          <input className="mh-input" id="postal_code" name="postal_code" inputMode="numeric" maxLength={5} autoComplete="postal-code" value={form.postal_code} onChange={(e) => onChange({ postal_code: e.target.value })} {...wrong} />
        ))}
      </div>
      <p className="sm ink-muted">{typing && `${t.areaTyping} `}<button type="button" className="linklike" onClick={() => onChange({ unlisted: typing ? "" : "1" })}>{typing ? t.areaUseList : t.areaNotFound}</button></p>
    </>
  );
}

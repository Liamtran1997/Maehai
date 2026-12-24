import { Link } from "react-router-dom";
import { t } from "../../i18n";
import { gaps, type Form } from "./form";

/** A product starts hidden. This is what is still missing, and the button that puts it in the shop anyway or at last. */
export function PublishPanel({ form, busy, onPublish }: { form: Form; busy: boolean; onPublish: () => void }) {
  const g = gaps(form);
  const step = (done: boolean, text: string, more?: React.ReactNode) => <li><span aria-hidden="true">{done ? "✓" : "○"}</span> <span className={done ? "ink-muted" : "bold"}>{text}</span>{!done && more}</li>;
  return (
    <section className="apanel" aria-label={t("ก่อนแสดงบนร้าน")}>
      <h2>{t("ยังไม่แสดงบนร้าน")}</h2>
      <ul className="problems">
        {step(!g.photo, t("มีรูปสินค้า"), <> <a href="#p-photos">{t("เพิ่มรูป")}</a></>)}
        {g.uncounted.length < form.variants.length && step(!g.stock, t("มีของในสต็อก"), <> <Link to="/warehouse/new/receipt">{t("รับของเข้าคลังกลาง")}</Link></>)}
      </ul>
      {g.uncounted.length > 0 && <p className="sm">{t("ขนาด {0} ไม่นับสต็อก ลูกค้าสั่งได้ไม่จำกัด", g.uncounted.join(", "))}</p>}
      {(g.photo || g.stock) && <p className="sm ink-muted">{t("แสดงตอนนี้ได้ แต่ลูกค้าจะเห็นว่าไม่มีรูปหรือของหมด")}</p>}
      <div><button type="button" className={`mh-btn mh-btn--sm mh-btn--${g.photo || g.stock ? "secondary" : "primary"}`} disabled={busy} onClick={onPublish}>{t("บันทึกและแสดงบนร้าน")}</button></div>
    </section>
  );
}

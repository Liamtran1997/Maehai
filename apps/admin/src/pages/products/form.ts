import { formatTHB } from "@maehai/ui";
import { bahtToSatang, satangToInput, type AdminProduct, type ProductImage, type ProductIn } from "../../lib/api";
import { t } from "../../i18n";

export type VariantForm = { sku: string; label: string; label_en: string; price: string; weight: string; existing: boolean; track: boolean; available: number | null };
export type Form = Omit<ProductIn, "variants"> & { variants: VariantForm[]; id?: number; images?: ProductImage[] };

export const BANDS = [{ v: "yellow", l: t("ยางเหลือง") }, { v: "red", l: t("ยางแดง") }, { v: "green", l: t("ยางเขียว") }];
export const BADGES = [{ v: "", l: t("ไม่มี") }, { v: "best_seller", l: t("ขายดี") }, { v: "new", l: t("ใหม่") }];

export const blankVariant = (): VariantForm => ({ sku: "", label: "", label_en: "", price: "", weight: "", existing: false, track: true, available: null });
export const blank = (category: string): Form => ({
  category_slug: category, slug: "", name: "", name_en: "", subtitle: "", subtitle_en: "", description: "", description_en: "",
  ingredients: "", ingredients_en: "", bands: [], badge: "",
  fda_number: "", storage_note: "", storage_note_en: "", is_active: false, is_featured: false, sort_order: 0, shelf_life_days: null, variants: [blankVariant()],
});
export const fromProduct = (p: AdminProduct): Form => ({
  id: p.id, images: p.images, category_slug: p.category.slug, slug: p.slug, name: p.name, name_en: p.name_en,
  subtitle: p.subtitle, subtitle_en: p.subtitle_en, description: p.description, description_en: p.description_en,
  ingredients: p.ingredients, ingredients_en: p.ingredients_en, bands: p.bands, badge: p.badge, fda_number: p.fda_number,
  storage_note: p.storage_note, storage_note_en: p.storage_note_en, is_active: p.is_active, is_featured: p.is_featured, sort_order: p.sort_order, shelf_life_days: p.shelf_life_days,
  variants: p.variants.map((v) => ({ sku: v.sku, label: v.label, label_en: v.label_en, price: satangToInput(v.price_satang), weight: v.weight_grams ? String(v.weight_grams) : "", existing: true, track: v.available !== null, available: v.available ?? null })),
});

/** Validates the form and builds the API payload, or returns a message for staff. */
export function toPayload(f: Form): ProductIn | string {
  if (!f.name.trim()) return t("กรอกชื่อสินค้า");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug)) return t("slug ใช้ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลางเท่านั้น เช่น moo-yo-garlic");
  const variants: ProductIn["variants"] = [];
  for (const v of f.variants) {
    const price = bahtToSatang(v.price);
    if (!v.label.trim() || !v.sku.trim()) return t("ทุกขนาดต้องมีชื่อขนาดและรหัส SKU");
    if (price === null || price === 0) return t("ราคาของขนาด “{0}” ไม่ถูกต้อง", v.label);
    const w = v.weight.trim() ? parseInt(v.weight, 10) : null;
    if (w !== null && (!Number.isFinite(w) || w <= 0)) return t("น้ำหนักของขนาด “{0}” ไม่ถูกต้อง", v.label);
    variants.push({ label: v.label.trim(), label_en: v.label_en.trim(), sku: v.sku.trim(), price_satang: price, weight_grams: w, is_active: true, track_stock: v.track });
  }
  const { id: _id, images: _imgs, variants: _v, ...rest } = f;
  return { ...rest, variants };
}

/** What a customer would miss if this product were in the shop now. */
export function gaps(f: Pick<Form, "images" | "variants">) {
  const counted = f.variants.filter((v) => v.track);
  return { photo: !f.images?.length, stock: counted.length > 0 && counted.every((v) => !v.available), uncounted: f.variants.filter((v) => !v.track).map((v) => v.label) };
}

/** One line under the product name: category, number of sizes, and the price range the shop shows. */
export function formSummary(f: Form, categoryName: string) {
  const prices = f.variants.map((v) => bahtToSatang(v.price)).filter((n): n is number => n !== null && n > 0);
  const money = (n: number) => formatTHB(n, { hideZeroSatang: true });
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const range = prices.length === 0 ? t("ยังไม่มีราคา") : lo === hi ? money(lo) : t("{0} ถึง {1}", money(lo), money(hi));
  return t("หมวด {0} · {1} ขนาด · {2}", categoryName, f.variants.length, range);
}

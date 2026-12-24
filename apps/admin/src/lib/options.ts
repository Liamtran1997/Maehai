import { DocKind, DocStatus, OrderChannel, RefundMethod, SourceKind, WasteKind } from "@maehai/api-client";
import { t } from "../i18n";

/** Choices that appear in more than one place, or that mirror an enum of the API. Shown with <Options>. */
export type Option = { v: string; l: string };

export const WASTE_KINDS: Option[] = [       // "other" needs a note
  { v: WasteKind.EXPIRED, l: t("หมดอายุ") },
  { v: WasteKind.DAMAGED, l: t("แตก/เสียหาย") },
  { v: WasteKind.SAMPLE, l: t("ชิม/ตัวอย่าง") },
  { v: WasteKind.INTERNAL, l: t("ใช้ในร้าน") },
  { v: WasteKind.OTHER, l: t("อื่นๆ") },
];

export const DOC_KINDS: Option[] = [
  { v: DocKind.RECEIPT, l: t("ใบรับสินค้า (IN)") },
  { v: DocKind.TRANSFER, l: t("ใบส่งสินค้า (TR)") },
  { v: DocKind.RETURN, l: t("ใบคืนสินค้า (RT)") },
  { v: DocKind.COUNT, l: t("ใบนับสต็อก (CNT)") },
];

export const DOC_STATUSES: Option[] = [
  { v: DocStatus.SENT, l: t("กำลังส่ง / รอรับ") },
  { v: DocStatus.SENT_BACK, l: t("กำลังส่งคืน") },
  { v: DocStatus.RECEIVED_FULL, l: t("รับครบ") },
  { v: DocStatus.RECEIVED_PARTIAL, l: t("รับบางส่วน") },
  { v: DocStatus.RECEIVED_NONE, l: t("ไม่รับทั้งหมด") },
  { v: DocStatus.CANCELLED, l: t("ยกเลิก##status") },
  { v: DocStatus.CLOSED, l: t("รับคืนแล้ว") },
  { v: DocStatus.POSTED, l: t("บันทึกแล้ว") },
];

export const SOURCE_KINDS: Option[] = [
  { v: SourceKind.MADE, l: t("ผลิตเอง") },
  { v: SourceKind.BUY, l: t("ซื้อ") },
  { v: SourceKind.OTHER, l: t("อื่นๆ") },
];

export const CHANNELS: Option[] = [
  { v: OrderChannel.ONLINE, l: t("ออนไลน์") },
  { v: OrderChannel.LINE, l: "LINE" },
  { v: OrderChannel.PHONE, l: t("โทรศัพท์") },
];

export const REFUND_METHODS: Option[] = [
  { v: RefundMethod.TRANSFER, l: t("โอนเงิน") },
  { v: RefundMethod.CASH, l: t("เงินสด") },
  { v: RefundMethod.OTHER, l: t("อื่นๆ") },
];

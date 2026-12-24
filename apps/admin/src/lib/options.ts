import { CustomerSort, DocKind, DocStatus, OrderChannel, PromptPayIdType, RefundMethod, ReportCompare, ReportPeriod, SourceKind, WasteKind, type LabelledEnum } from "@maehai/api-client";
import { label, t } from "../i18n";

/** Choices that appear in more than one place, or that mirror an enum of the API. Shown with <Options>. */
export type Option = { v: string; l: string };
const choices = (name: LabelledEnum, values: Record<string, string>): Option[] => Object.values(values).map((v) => ({ v, l: label(name, v) }));

export const WASTE_KINDS = choices("WasteKind", WasteKind);

export const PROMPTPAY_ID_TYPES = choices("PromptPayIdType", PromptPayIdType);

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

export const SOURCE_KINDS = choices("SourceKind", SourceKind);

export const CHANNELS = choices("OrderChannel", OrderChannel);

export const REFUND_METHODS = choices("RefundMethod", RefundMethod);

export const REPORT_PERIODS = choices("ReportPeriod", ReportPeriod);

export const REPORT_COMPARES = choices("ReportCompare", ReportCompare);

export const CUSTOMER_SORTS = choices("CustomerSort", CustomerSort);

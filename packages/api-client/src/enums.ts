// Written by `pnpm gen:api` from the API's own enums (export_enums.py). Do not edit.

export const Role = {
  OWNER: "owner",
  MANAGER: "manager",
  BRANCH_MANAGER: "branch_manager",
  SALES: "sales",
  WAREHOUSE: "warehouse",
  CONTENT: "content",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const Perm = {
  REPORTS_VIEW: "reports.view",
  ORDERS_VIEW: "orders.view",
  ORDERS_CREATE: "orders.create",
  ORDERS_QUOTE: "orders.quote",
  ORDERS_FULFIL: "orders.fulfil",
  ORDERS_CANCEL: "orders.cancel",
  ORDERS_CANCEL_PAID: "orders.cancel_paid",
  PAYMENTS_REVIEW: "payments.review",
  CATALOG_VIEW: "catalog.view",
  COUPONS_VIEW: "coupons.view",
  CATALOG_EDIT: "catalog.edit",
  PRICING_MANAGE: "pricing.manage",
  INVENTORY_VIEW: "inventory.view",
  INVENTORY_ADJUST: "inventory.adjust",
  INVENTORY_RECEIVE: "inventory.receive",
  INVENTORY_TRANSFER: "inventory.transfer",
  INVENTORY_RECEIVE_TRANSFER: "inventory.receive_transfer",
  INVENTORY_RECEIVE_RETURN: "inventory.receive_return",
  INVENTORY_APPROVE: "inventory.approve",
  STAFF_MANAGE: "staff.manage",
  CAMPAIGNS_EDIT: "campaigns.edit",
  CAMPAIGNS_PUBLISH: "campaigns.publish",
} as const;
export type Perm = (typeof Perm)[keyof typeof Perm];

export const AuditAction = {
  CAMPAIGN_CREATE: "campaign.create",
  CAMPAIGN_DELETE: "campaign.delete",
  CAMPAIGN_DUPLICATE: "campaign.duplicate",
  CAMPAIGN_END: "campaign.end",
  CAMPAIGN_HERO: "campaign.hero",
  CAMPAIGN_HERO_POSTER: "campaign.hero_poster",
  CAMPAIGN_HERO_VIDEO: "campaign.hero_video",
  CAMPAIGN_HERO_VIDEO_MOBILE: "campaign.hero_video_mobile",
  CAMPAIGN_PUBLISH: "campaign.publish",
  CAMPAIGN_UPDATE: "campaign.update",
  COUPON_CREATE: "coupon.create",
  COUPON_DELETE: "coupon.delete",
  COUPON_END: "coupon.end",
  COUPON_UPDATE: "coupon.update",
  INVENTORY_COUNT_APPROVE: "inventory.count_approve",
  INVENTORY_COUNT_REJECT: "inventory.count_reject",
  INVENTORY_DAY_CLOSE: "inventory.day_close",
  INVENTORY_IMPORT: "inventory.import",
  INVENTORY_LEVEL_SETTINGS: "inventory.level_settings",
  INVENTORY_LINE_GROUP: "inventory.line_group",
  INVENTORY_MATERIAL_CREATE: "inventory.material_create",
  INVENTORY_SUBSTITUTE_RECEIVE: "inventory.substitute_receive",
  INVENTORY_TRACK: "inventory.track",
  INVENTORY_WASTE_OVER_LIMIT: "inventory.waste_over_limit",
  ORDER_CANCEL_PAID: "order.cancel_paid",
  ORDER_REFUND: "order.refund",
  PASSWORD_CHANGE: "password.change",
  PRICE_CHANGE: "price.change",
  PRODUCT_CREATE: "product.create",
  PROMOTION_CREATE: "promotion.create",
  PROMOTION_DELETE: "promotion.delete",
  PROMOTION_END: "promotion.end",
  PROMOTION_UPDATE: "promotion.update",
  STAFF_CREATE: "staff.create",
  STAFF_RESET_PASSWORD: "staff.reset_password",
  STAFF_UPDATE: "staff.update",
} as const;
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export const OrderStatus = {
  PENDING_QUOTE: "pending_quote",
  WAITING_PAYMENT: "waiting_payment",
  PAID: "paid",
  PACKING: "packing",
  SHIPPED: "shipped",
  DONE: "done",
  CANCELLED: "cancelled",
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const OrderChannel = {
  ONLINE: "online",
  LINE: "line",
  PHONE: "phone",
} as const;
export type OrderChannel = (typeof OrderChannel)[keyof typeof OrderChannel];

export const OrderEventKind = {
  CREATED: "created",
  TERMS: "terms",
  FEE_QUOTED: "fee_quoted",
  SLIP_SUBMITTED: "slip_submitted",
  PAYMENT_REJECTED: "payment_rejected",
  STATUS: "status",
  BRANCH: "branch",
  REFUNDED: "refunded",
} as const;
export type OrderEventKind = (typeof OrderEventKind)[keyof typeof OrderEventKind];

export const PaymentStatus = {
  PENDING: "pending",
  SLIP_SUBMITTED: "slip_submitted",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
  EXPIRED: "expired",
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const RefundMethod = {
  TRANSFER: "transfer",
  CASH: "cash",
  OTHER: "other",
} as const;
export type RefundMethod = (typeof RefundMethod)[keyof typeof RefundMethod];

export const ShippingKind = {
  PICKUP: "pickup",
  CARRIER: "carrier",
  PARCEL: "parcel",
} as const;
export type ShippingKind = (typeof ShippingKind)[keyof typeof ShippingKind];

export const BranchKind = {
  CENTRAL: "central",
  STORE: "store",
} as const;
export type BranchKind = (typeof BranchKind)[keyof typeof BranchKind];

export const DocKind = {
  RECEIPT: "receipt",
  TRANSFER: "transfer",
  RETURN: "return",
  COUNT: "count",
} as const;
export type DocKind = (typeof DocKind)[keyof typeof DocKind];

export const DocStatus = {
  POSTED: "posted",
  SENT: "sent",
  RECEIVED_FULL: "received_full",
  RECEIVED_PARTIAL: "received_partial",
  RECEIVED_NONE: "received_none",
  CANCELLED: "cancelled",
  SENT_BACK: "sent_back",
  CLOSED: "closed",
  COUNTING: "counting",
  PENDING_APPROVAL: "pending_approval",
} as const;
export type DocStatus = (typeof DocStatus)[keyof typeof DocStatus];

export const SourceKind = {
  MADE: "made",
  BUY: "buy",
  OTHER: "other",
} as const;
export type SourceKind = (typeof SourceKind)[keyof typeof SourceKind];

export const WasteKind = {
  EXPIRED: "expired",
  DAMAGED: "damaged",
  SAMPLE: "sample",
  INTERNAL: "internal",
  OTHER: "other",
} as const;
export type WasteKind = (typeof WasteKind)[keyof typeof WasteKind];

export const StockReason = {
  RECEIVE: "receive",
  WASTE: "waste",
  COUNT: "count",
  TRANSFER_IN: "transfer_in",
  TRANSFER_OUT: "transfer_out",
  SALE: "sale",
  OPENING: "opening",
  COUNTER_SALE: "counter_sale",
  TRANSFER_CANCEL: "transfer_cancel",
  RETURN_IN: "return_in",
  RETURN_OUT: "return_out",
} as const;
export type StockReason = (typeof StockReason)[keyof typeof StockReason];

export const MaterialReason = {
  OPENING: "opening",
  RECEIVE: "receive",
  TRANSFER_IN: "transfer_in",
  TRANSFER_OUT: "transfer_out",
  TRANSFER_CANCEL: "transfer_cancel",
  RETURN_IN: "return_in",
  RETURN_OUT: "return_out",
  CONSUME: "consume",
  WASTE: "waste",
  COUNT: "count",
  CORRECTION: "correction",
} as const;
export type MaterialReason = (typeof MaterialReason)[keyof typeof MaterialReason];

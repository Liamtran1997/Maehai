// Written by `pnpm gen:api` from the API's own enums (export_enums.py). Do not edit.

export const DiscountKind = {
  PERCENT: "percent",
  AMOUNT: "amount",
  FREE_SHIPPING: "free_shipping",
} as const;
export type DiscountKind = (typeof DiscountKind)[keyof typeof DiscountKind];

export const PromotionScope = {
  PRODUCTS: "products",
  CATEGORIES: "categories",
  ALL: "all",
} as const;
export type PromotionScope = (typeof PromotionScope)[keyof typeof PromotionScope];

export const RunState = {
  OFF: "off",
  SCHEDULED: "scheduled",
  RUNNING: "running",
  ENDED: "ended",
  EXHAUSTED: "exhausted",
} as const;
export type RunState = (typeof RunState)[keyof typeof RunState];

export const CampaignStatus = {
  DRAFT: "draft",
  SCHEDULED: "scheduled",
  LIVE: "live",
  ENDED: "ended",
} as const;
export type CampaignStatus = (typeof CampaignStatus)[keyof typeof CampaignStatus];

export const CampaignTheme = {
  DEFAULT: "default",
  CANDLE_FESTIVAL: "candle_festival",
  SONGKRAN: "songkran",
  NEW_YEAR: "new_year",
} as const;
export type CampaignTheme = (typeof CampaignTheme)[keyof typeof CampaignTheme];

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
  REPORTS_BRANCH: "reports.branch",
  ORDERS_VIEW: "orders.view",
  ORDERS_CREATE: "orders.create",
  ORDERS_QUOTE: "orders.quote",
  ORDERS_FULFIL: "orders.fulfil",
  ORDERS_CANCEL: "orders.cancel",
  ORDERS_CANCEL_PAID: "orders.cancel_paid",
  PAYMENTS_REVIEW: "payments.review",
  PAYMENTS_ACCOUNTS: "payments.accounts",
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
  CUSTOMERS_VIEW: "customers.view",
  CLOSED_DAYS: "shop.closed_days",
  SYSTEM_HEALTH: "system.health",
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
  PAYMENT_ACCOUNT_ADD: "payment.account_add",
  PAYMENT_ACCOUNT_BLOCK: "payment.account_block",
  PAYMENT_ACCOUNT_CLOSE: "payment.account_close",
  PAYMENT_ACCOUNT_SWITCH: "payment.account_switch",
  PAYMENT_CONFIRM: "payment.confirm",
  PAYMENT_METHOD_SWITCH: "payment.method_switch",
  PAYMENT_REJECT: "payment.reject",
  PRICE_CHANGE: "price.change",
  PRODUCT_CREATE: "product.create",
  PROMOTION_CREATE: "promotion.create",
  PROMOTION_DELETE: "promotion.delete",
  PROMOTION_END: "promotion.end",
  PROMOTION_UPDATE: "promotion.update",
  MESSAGE_DISMISS: "message.dismiss",
  MESSAGE_RETRY: "message.retry",
  SHOP_CLOSE_DAYS: "shop.close_days",
  SHOP_OPEN_DAY: "shop.open_day",
  STAFF_CREATE: "staff.create",
  STAFF_RESET_PASSWORD: "staff.reset_password",
  STAFF_UPDATE: "staff.update",
  TWO_STEP_OFF: "two_step.off",
  TWO_STEP_ON: "two_step.on",
  TWO_STEP_RESET: "two_step.reset",
} as const;
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export const ReportPeriod = {
  TODAY: "today",
  YESTERDAY: "yesterday",
  LAST_7_DAYS: "last_7_days",
  LAST_30_DAYS: "last_30_days",
  THIS_MONTH: "this_month",
  LAST_MONTH: "last_month",
  CUSTOM: "custom",
} as const;
export type ReportPeriod = (typeof ReportPeriod)[keyof typeof ReportPeriod];

export const ReportCompare = {
  PREVIOUS_PERIOD: "previous_period",
  PREVIOUS_MONTH: "previous_month",
  PREVIOUS_YEAR: "previous_year",
  CUSTOM: "custom",
  NONE: "none",
} as const;
export type ReportCompare = (typeof ReportCompare)[keyof typeof ReportCompare];

export const ChartUnit = {
  HOUR: "hour",
  DAY: "day",
  WEEK: "week",
} as const;
export type ChartUnit = (typeof ChartUnit)[keyof typeof ChartUnit];

export const CustomerSort = {
  RECENT: "recent",
  SPENT: "spent",
  ORDERS: "orders",
} as const;
export type CustomerSort = (typeof CustomerSort)[keyof typeof CustomerSort];

export const LedgerKind = {
  RECEIVED: "received",
  REFUNDED: "refunded",
} as const;
export type LedgerKind = (typeof LedgerKind)[keyof typeof LedgerKind];

export const OrderStatus = {
  PENDING_QUOTE: "pending_quote",
  WAITING_PAYMENT: "waiting_payment",
  PAID: "paid",
  PACKING: "packing",
  READY: "ready",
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
  PAYMENT_SHORT: "payment_short",
  PAYMENT_SURPLUS: "payment_surplus",
  STATUS: "status",
  BRANCH: "branch",
  DATE: "date",
  REFUNDED: "refunded",
} as const;
export type OrderEventKind = (typeof OrderEventKind)[keyof typeof OrderEventKind];

export const PaymentStatus = {
  PENDING: "pending",
  SLIP_SUBMITTED: "slip_submitted",
  CONFIRMED: "confirmed",
  SHORT: "short",
  SURPLUS: "surplus",
  REJECTED: "rejected",
  FAILED: "failed",
  EXPIRED: "expired",
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentMethod = {
  PROMPTPAY: "promptpay",
  TRUEMONEY: "truemoney",
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const GatewayFailure = {
  DECLINED: "declined",
  NO_FUNDS: "no_funds",
  UNAVAILABLE: "unavailable",
  OTHER: "other",
} as const;
export type GatewayFailure = (typeof GatewayFailure)[keyof typeof GatewayFailure];

export const RefundMethod = {
  TRANSFER: "transfer",
  CASH: "cash",
  GATEWAY: "gateway",
  OTHER: "other",
} as const;
export type RefundMethod = (typeof RefundMethod)[keyof typeof RefundMethod];

export const RefundReason = {
  CANCELLED: "cancelled",
  OVERPAID: "overpaid",
  SURPLUS: "surplus",
} as const;
export type RefundReason = (typeof RefundReason)[keyof typeof RefundReason];

export const AccountStatus = {
  DRAFT: "draft",
  ACTIVE: "active",
  RETIRING: "retiring",
  BLOCKED: "blocked",
  CLOSED: "closed",
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export const PromptPayIdType = {
  TAX_ID: "tax_id",
  NATIONAL_ID: "national_id",
  PHONE: "phone",
} as const;
export type PromptPayIdType = (typeof PromptPayIdType)[keyof typeof PromptPayIdType];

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

export const MaterialKind = {
  MATERIAL: "material",
  SUPPLY: "supply",
  OTHER: "other",
} as const;
export type MaterialKind = (typeof MaterialKind)[keyof typeof MaterialKind];

export const WasteKind = {
  EXPIRED: "expired",
  DAMAGED: "damaged",
  SAMPLE: "sample",
  INTERNAL: "internal",
  OTHER: "other",
} as const;
export type WasteKind = (typeof WasteKind)[keyof typeof WasteKind];

export const StockNote = {
  SOLD_OUT: "sold_out_at_counter",
  CSV_IMPORT: "csv_import",
} as const;
export type StockNote = (typeof StockNote)[keyof typeof StockNote];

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

/** Every code an error or notice can carry. The wording is in text/messages.ts. */
export type MessageCode =
  | "PHOTO_TYPES"
  | "BAD_PHOTO_ORDER"
  | "TOO_MANY_PHOTOS"
  | "CATEGORY_SLUG_TAKEN"
  | "CATEGORY_IN_USE"
  | "PRICE_BELOW_DISCOUNT"
  | "BAD_SCOPE"
  | "CHOOSE_PRODUCTS"
  | "CHOOSE_CATEGORIES"
  | "PROMOTION_STARTED"
  | "BAD_BANDS"
  | "BAD_BADGE"
  | "DUPLICATE_SIZES"
  | "UNKNOWN_CATEGORY"
  | "PRODUCT_SLUG_TAKEN"
  | "UNKNOWN_THEME"
  | "UNKNOWN_HERO_KIND"
  | "UNKNOWN_PRODUCTS"
  | "ALREADY_PUBLISHED"
  | "END_PASSED"
  | "STILL_DRAFT"
  | "ALREADY_ENDED"
  | "ONLY_DRAFTS_DELETED"
  | "HERO_TOO_BIG"
  | "HERO_TYPES"
  | "POSTER_TYPES"
  | "BAD_PREVIEW_LINK"
  | "CAMPAIGN_NOT_FOUND"
  | "VIDEO_TYPES"
  | "VIDEO_TOO_BIG"
  | "BAD_COLOR"
  | "COLOR_TOO_LIGHT"
  | "CAMPAIGN_END_BEFORE_START"
  | "CAMPAIGN_OVERLAP"
  | "NO_HERO_IMAGE"
  | "NO_ANIMATION_POSTER"
  | "NO_VIDEO"
  | "NO_VIDEO_POSTER"
  | "BAR_NEEDS_TEXT"
  | "CANNOT_PUBLISH"
  | "NOT_AN_ANIMATION"
  | "FORBIDDEN"
  | "MUST_CHANGE_PASSWORD"
  | "WRONG_LOGIN"
  | "WRONG_CURRENT_PASSWORD"
  | "PASSWORD_UNCHANGED"
  | "PASSWORD_WEAK"
  | "OWN_PASSWORD_ELSEWHERE"
  | "UNKNOWN_BRANCHES"
  | "BRANCH_MANAGER_NEEDS_ONE_STORE"
  | "BAD_USERNAME"
  | "BAD_ROLE"
  | "USERNAME_TAKEN"
  | "CANNOT_DEMOTE_YOURSELF"
  | "LAST_OWNER"
  | "TOO_MANY_REQUESTS"
  | "NOT_AN_IMAGE"
  | "IMAGE_TOO_BIG"
  | "BAD_PERCENT"
  | "END_BEFORE_START"
  | "BAD_DISCOUNT_KIND"
  | "ITEM_QUANTITY_RANGE"
  | "BAD_CART"
  | "BAD_SHIPPING_METHOD"
  | "TERMS_REQUIRED"
  | "ITEMS_UNAVAILABLE"
  | "PASSWORD_REFUSED"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_COMMON"
  | "PASSWORD_ALL_DIGITS"
  | "PASSWORD_TOO_SIMILAR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "REQUEST_REFUSED"
  | "WORKER_STOPPED"
  | "SCHEDULER_STOPPED"
  | "JOB_FAILING"
  | "LIMITS_OFF"
  | "BACKUP_MISSING"
  | "LINE_NOT_SENT"
  | "TWO_STEP_REQUIRED"
  | "TWO_STEP_WRONG"
  | "TWO_STEP_NOT_STARTED"
  | "TWO_STEP_ALREADY_ON"
  | "TWO_STEP_OFF"
  | "OWN_TWO_STEP_ELSEWHERE"
  | "BAD_CODE"
  | "CAP_ONLY_FOR_PERCENT"
  | "FREE_SHIPPING_HAS_NO_CAP"
  | "COUPON_CODE_TAKEN"
  | "USED_CODE_CANNOT_CHANGE"
  | "USED_CODE_CANNOT_GO"
  | "USED_UP"
  | "PHONE_USED_UP"
  | "NOT_FOR_DISCOUNTED"
  | "NOT_FOR_THIS_TOTAL"
  | "BELOW_MINIMUM"
  | "FREE_SHIPPING_NEEDS_DELIVERY"
  | "COUPON_NOT_FOUND"
  | "NOT_YOUR_BRANCH"
  | "SLIP_NOT_FOUND"
  | "SENDER_CANNOT_RECEIVE"
  | "OWN_SLIP_NEEDS_REASON"
  | "SUBSTITUTE_NEEDS_REASON"
  | "BAD_KIND"
  | "MATERIAL_CODE_TAKEN"
  | "CODE_IS_A_SKU"
  | "EXPIRY_NEEDED"
  | "EXPIRY_PAST"
  | "BAD_DATE_RANGE"
  | "BAD_DATE"
  | "USE_A_RECEIPT"
  | "BAD_REASON"
  | "NOT_A_COUNT"
  | "NOT_COUNTING"
  | "NOT_WAITING_FOR_APPROVAL"
  | "CANNOT_APPROVE_OWN"
  | "RECOUNT_NEEDS_REASON"
  | "CANNOT_COUNT"
  | "LINE_NOT_IN_COUNT"
  | "COUNT_INCOMPLETE"
  | "COUNT_STALE"
  | "BAD_LINE"
  | "COUNTED_BAD"
  | "COUNTED_RANGE"
  | "COUNTED_TOO_FINE"
  | "COUNTED_NOT_WHOLE"
  | "COUNTED_BELOW_RESERVED"
  | "COUNTED_NEGATIVE"
  | "BAD_SOLD_QUANTITY"
  | "ITEM_NOT_TRACKED"
  | "NO_CENTRAL_BRANCH"
  | "BAD_QUANTITY"
  | "QUANTITY_RANGE"
  | "QUANTITY_TOO_FINE"
  | "QUANTITY_NOT_WHOLE"
  | "BAD_RECEIVED_QUANTITY"
  | "RECEIVED_RANGE"
  | "NO_LINES"
  | "TOO_MANY_LINES"
  | "SKU_OR_MATERIAL"
  | "UNKNOWN_SKU"
  | "TRACK_FIRST"
  | "UNKNOWN_MATERIAL"
  | "DUPLICATE_LINES"
  | "NEGATIVE_COST"
  | "NOT_ENOUGH_TO_SEND"
  | "NOT_ENOUGH_MATERIAL"
  | "SOURCE_HIDDEN"
  | "BAD_DESTINATION"
  | "VEHICLE_REQUIRED"
  | "NOT_A_TRANSFER"
  | "TRANSFER_CANNOT_BE_CANCELLED"
  | "ONLY_CREATOR_CANCELS"
  | "CANCEL_NEEDS_REASON"
  | "TRANSFER_CLOSED"
  | "BAD_ANSWER"
  | "ANSWER_EVERY_LINE"
  | "OTHER_NEEDS_DETAIL"
  | "REFUSAL_NEEDS_REASON"
  | "ONLY_STORES_RETURN"
  | "NOT_A_RETURN"
  | "RETURN_CLOSED"
  | "MORE_THAN_SENT"
  | "NOT_ENOUGH_FOR_ORDER"
  | "BRANCH_IS_SHORT"
  | "CHOOSE_WASTE_KIND"
  | "OTHER_NEEDS_NOTE"
  | "OVER_LIMIT"
  | "USE_A_COUNT"
  | "BELOW_RESERVED"
  | "USE_NEEDS_NOTE"
  | "STILL_IN_STOCK"
  | "BAD_NUMBER"
  | "NOT_TRACKED"
  | "CSV_BAD_NUMBER"
  | "CSV_TOO_BIG"
  | "CSV_MISSING_COLUMNS"
  | "CSV_TOO_MANY_ROWS"
  | "CSV_UNKNOWN_SKU"
  | "CSV_UNKNOWN_BRANCH"
  | "CSV_NOT_YOUR_BRANCH"
  | "CSV_NO_DAILY"
  | "CSV_BAD_TRACKING"
  | "CSV_DUPLICATE_ROW"
  | "CSV_TRACKING_CONFLICT"
  | "CSV_STOCK_NEEDS_ON_HAND"
  | "CSV_NONE_NEEDS_BLANKS"
  | "CSV_ONLY_OPENING"
  | "CSV_BELOW_RESERVED"
  | "CSV_HAS_ERRORS"
  | "ORDER_NOT_YOUR_BRANCH"
  | "YOUR_BRANCH_IS_SHORT"
  | "PICKUP_KEEPS_BRANCH"
  | "DATE_PAST"
  | "ORDER_CLOSED"
  | "LOOKUP_FAILED"
  | "ORDER_NOT_FOUND"
  | "BAD_PHONE"
  | "BAD_POSTAL_CODE"
  | "ADDRESS_INCOMPLETE"
  | "ADDRESS_UNKNOWN"
  | "BAD_STATUS_MOVE"
  | "MONEY_STATUS"
  | "FEE_LOCKED"
  | "FEE_WAIVED"
  | "PRICE_CHANGED"
  | "PICKUP_NOT_SHIPPED"
  | "ONLY_PICKUP_IS_READY"
  | "CHECK_SLIP_BEFORE_CANCEL"
  | "CHECK_SLIP_FIRST"
  | "NOT_PAYABLE"
  | "PROMPTPAY_NOT_SET"
  | "METHOD_NOT_OFFERED"
  | "AMOUNT_NOT_ALLOWED"
  | "GATEWAY_DOWN"
  | "GATEWAY_DECIDES"
  | "BAD_WEBHOOK"
  | "SLIP_TYPES"
  | "SLIP_TOO_BIG"
  | "PAYMENT_CLOSED"
  | "SLIP_ALREADY_USED"
  | "ACCOUNT_IS_BLOCKED"
  | "BAD_PROMPTPAY_ID"
  | "ACCOUNT_EXISTS"
  | "ACCOUNT_NAME_NOT_CHECKED"
  | "ACCOUNT_CANNOT_BE_USED"
  | "ACCOUNT_ALREADY_ACTIVE"
  | "ACCOUNT_IN_USE"
  | "ACCOUNT_HAS_SLIPS"
  | "ACCOUNT_STILL_WATCHED"
  | "WRONG_PASSWORD"
  | "NO_SLIP"
  | "NOT_WAITING_FOR_REVIEW"
  | "NOTHING_TO_REFUND"
  | "REFUND_TOO_MUCH"
  | "PARTIAL_REFUND_NEEDS_REASON"
  | "BAD_REFUND_DATE"
  | "REPORT_DATES_MISSING"
  | "REPORT_DATES_REVERSED"
  | "REPORT_DATES_FUTURE"
  | "REPORT_TOO_LONG"
  | "DATE_TOO_SOON"
  | "SHOP_CLOSED_THAT_DAY"
  | "CLOSED_DAYS_REVERSED"
  | "CLOSED_DAYS_PAST"
  | "CLOSED_DAYS_TOO_MANY";

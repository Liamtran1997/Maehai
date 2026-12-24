import { useQueryClient } from "@tanstack/react-query";

/** First part of every query key. A key is written here once, so what a change refreshes cannot miss a screen by a typo. */
export const KEY = {
  me: "me", todo: "todo", overview: "overview", staff: "staff", roles: "roles", audit: "audit",
  orders: "orders", order: "order", orderOptions: "order-options",
  customers: "customers", expiring: "expiring",
  failedMessages: "failed-messages",
  closedDays: "closed-days", schedule: "schedule",
  paymentMethods: "payment-methods",
  paymentAccounts: "payment-accounts",
  products: "admin-products", categories: "admin-categories", priceHistory: "price-history",
  promotions: "promotions", coupons: "coupons", couponUses: "coupon-uses",
  campaigns: "campaigns", campaign: "campaign", campaignSummary: "campaign-summary",
  branches: "branches", branchSettings: "branch-settings", sources: "sources",
  stock: "stock", movements: "movements", materials: "materials", documents: "documents", document: "document", counts: "counts", report: "report",
} as const;
export type Key = (typeof KEY)[keyof typeof KEY];

/** Everything that may look different after goods moved: a slip, a count, waste, a counter sale. */
export const STOCK_KEYS: Key[] = [KEY.stock, KEY.expiring, KEY.movements, KEY.materials, KEY.documents, KEY.document, KEY.counts, KEY.report, KEY.overview, KEY.todo];
/** Everything that may look different after an order changed. */
export const ORDER_KEYS: Key[] = [KEY.orders, KEY.order, KEY.orderOptions, KEY.stock, KEY.overview, KEY.todo, KEY.closedDays];

/** refresh(KEY.coupons) or refresh(...STOCK_KEYS): the screens that show this data load it again. */
export function useRefresh() {
  const qc = useQueryClient();
  return (...keys: Key[]) => { for (const k of keys) void qc.invalidateQueries({ queryKey: [k] }); };
}

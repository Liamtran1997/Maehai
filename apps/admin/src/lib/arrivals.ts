import type { Schemas } from "@maehai/api-client";
import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { ring } from "./chime";
import { KEY, useRefresh } from "./queries";
import { toast } from "./toast";

type Todo = Schemas["Todo"];

/** Tells staff about orders and slips that came in while the back office is open. What was there when it opened is no news. */
export function useArrivals(todo: Todo | undefined) {
  const refresh = useRefresh();
  const seen = useRef<{ order: number; slip: number } | null>(null);
  useEffect(() => {
    if (!todo) return;
    const now = { order: todo.newest_order?.id ?? 0, slip: todo.newest_slip?.id ?? 0 };
    const before = seen.current;
    seen.current = now;
    if (!before) return;
    const order = now.order > before.order ? todo.newest_order : null;
    const slip = now.slip > before.slip ? todo.newest_slip : null;
    if (order) toast(t("คำสั่งซื้อใหม่ {0}", order.order), `/orders/${order.order}`);
    if (slip) toast(t("สลิปใหม่รอตรวจ {0}", slip.order), `/orders/${slip.order}`);
    if (!order && !slip) return;
    ring(`${now.order}-${now.slip}`);
    refresh(KEY.orders, KEY.order);
  }, [todo]); // eslint-disable-line react-hooks/exhaustive-deps
}

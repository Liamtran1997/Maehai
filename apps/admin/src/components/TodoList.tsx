import { Perm, OrderStatus, type Schemas } from "@maehai/api-client";
import { Link } from "react-router-dom";
import { t } from "../i18n";
import { useAuth } from "../lib/auth";
import { SLIP_TAB } from "../lib/status";

/** What needs doing, for this person. Every row opens the list it counts. */
export function TodoList({ todo }: { todo: Schemas["Todo"] }) {
  const { can } = useAuth();
  const rows = [
    { n: todo.slips_to_check, text: t("สลิปรอตรวจ"), to: `/orders?status=${SLIP_TAB}`, perm: Perm.PAYMENTS_REVIEW },
    { n: todo.pending_quote, text: t("รอร้านแจ้งค่าจัดส่ง"), to: `/orders?status=${OrderStatus.PENDING_QUOTE}`, perm: Perm.ORDERS_QUOTE },
    { n: todo.to_pack, text: t("ชำระแล้ว รอจัดเตรียม"), to: `/orders?status=${OrderStatus.PAID}`, perm: Perm.ORDERS_FULFIL },
    { n: todo.ready, text: t("พร้อมรับ รอลูกค้ามารับ"), to: `/orders?status=${OrderStatus.READY}`, perm: Perm.ORDERS_FULFIL },
    { n: todo.low_stock, text: t("สินค้าใกล้หมด (ตามสาขา)"), to: "/warehouse?tab=stock&low=1", perm: Perm.INVENTORY_VIEW },
    ...(todo.expiring ? [{ n: todo.expiring, text: t("ของหมดอายุหรือใกล้หมดอายุ"), to: "/warehouse?tab=expiry", perm: Perm.INVENTORY_VIEW }] : []),
    { n: todo.slips_to_receive, text: t("ใบส่ง/คืนสินค้ารอสาขายืนยัน"), to: "/warehouse?tab=docs&arriving=1", perm: Perm.INVENTORY_VIEW },
    { n: todo.waiting_payment, text: t("รอลูกค้าชำระเงิน"), to: `/orders?status=${OrderStatus.WAITING_PAYMENT}`, perm: Perm.ORDERS_QUOTE },
  ].filter((r) => can(r.perm));
  return (
    <ul className="todo">
      {rows.map((r) => (
        <li key={r.to}><Link className={`todo__row${r.n === 0 ? " todo__row--none" : ""}`} to={r.to}><span className="n num">{r.n}</span><span className="grow">{r.text}</span><span aria-hidden="true">›</span></Link></li>
      ))}
    </ul>
  );
}

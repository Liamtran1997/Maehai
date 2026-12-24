import { Perm } from "@maehai/api-client";
import { StatusPill, formatTHB } from "@maehai/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { TodoList } from "../components/TodoList";
import { showDate, t } from "../i18n";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { KEY } from "../lib/queries";
import { orderPill } from "../lib/status";
import { Sales } from "./dashboard/Sales";

/** Everybody sees what needs doing. Whoever runs the shop or a branch sees its sales as well. */
export function Dashboard() {
  const { can, user } = useAuth();
  const showSales = can(Perm.REPORTS_BRANCH);
  const todoOnly = useQuery({ queryKey: [KEY.todo], enabled: !showSales, queryFn: async () => unwrap(await api.GET("/api/admin/reports/todo")) });
  const recent = useQuery({ queryKey: [KEY.orders, "recent"], enabled: can(Perm.ORDERS_VIEW), queryFn: async () => unwrap(await api.GET("/api/admin/orders", { params: { query: { limit: 5 } } })) });

  return (
    <div className="dash">
      <div className="topbar"><h1>{t("ภาพรวม")}</h1></div>
      {user?.two_step_advised && <div className="notice notice--info" role="note"><p>{t("บัญชีนี้ทำได้หลายอย่างแต่มีแค่รหัสผ่านป้องกัน")} <Link className="bold" to="/account">{t("เปิดการยืนยันสองขั้นตอน")}</Link></p></div>}
      {showSales && <Sales />}
      {!showSales && todoOnly.data && (
        <section className="apanel">
          <h2>{t("ต้องจัดการ")}</h2>
          <TodoList todo={todoOnly.data} />
        </section>
      )}

      {can(Perm.ORDERS_VIEW) && <section className="apanel">
        <div className="apanel-head"><h2>{t("คำสั่งซื้อล่าสุด")}</h2><Link className="sm bold" to="/orders">{t("ดูทั้งหมด")}</Link></div>
        <div className="mh-tablewrap" style={{ border: 0 }}>
          <table className="mh-table">
            <thead><tr><th>{t("เลขที่สั่งซื้อ")}</th><th>{t("ลูกค้า")}</th><th>{t("วิธีรับ")}</th><th className="r">{t("ยอดรวม")}</th><th>{t("สถานะ")}</th><th>{t("สั่งเมื่อ")}</th></tr></thead>
            <tbody>
              {recent.data?.items.map((o) => (
                <tr key={o.number}>
                  <td><Link className="mh-code" to={`/orders/${o.number}`}>{o.number}</Link></td><td>{o.customer_name}</td><td>{o.shipping_method.name}</td>
                  <td className="r">{o.total_satang === null ? t("รอแจ้งค่าส่ง") : formatTHB(o.total_satang)}</td><td><StatusPill {...orderPill(o)} /></td><td>{showDate(o.created_at)}</td>
                </tr>
              ))}
              {recent.data?.items.length === 0 && <tr><td colSpan={6} className="ink-muted">{t("ยังไม่มีคำสั่งซื้อ")}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}
    </div>
  );
}

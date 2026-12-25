import { Perm, noticeText } from "@maehai/api-client";
import { BrandLogo } from "@maehai/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { KEY } from "../lib/queries";
import { api, unwrap } from "../lib/api";
import { useArrivals } from "../lib/arrivals";
import { useAuth } from "../lib/auth";
import { showDateTime } from "../lib/datetime";
import { Account } from "../pages/Account";
import { confirmLeave } from "../lib/unsaved";
import { Icon } from "./Icon";
import { LangSwitch } from "./LangSwitch";
import { SessionExpired } from "./SessionExpired";
import { Toasts } from "./Toasts";
import { t, label, lang } from "../i18n";

// Menu grouped by what staff are doing. Each item names the permission needed to see it; the server enforces the same rules.
const GROUPS = [
  { title: null, items: [{ to: "/", label: t("ภาพรวม"), icon: "home", perm: null, end: true }] },
  { title: t("งานขาย"), items: [
    { to: "/orders", label: t("คำสั่งซื้อ"), icon: "orders", perm: Perm.ORDERS_VIEW, badge: "orders" },
    { to: "/customers", label: t("ลูกค้า"), icon: "customer", perm: Perm.CUSTOMERS_VIEW },
    { to: "/coupons", label: t("โค้ดส่วนลด"), icon: "coupon", perm: Perm.COUPONS_VIEW },
    { to: "/promotions", label: t("โปรโมชัน"), icon: "promo", perm: Perm.CATALOG_VIEW },
  ] },
  { title: t("สินค้า"), items: [
    { to: "/products", label: t("สินค้า"), icon: "products", perm: Perm.CATALOG_VIEW },
    { to: "/categories", label: t("หมวดหมู่"), icon: "categories", perm: Perm.CATALOG_VIEW },
  ] },
  { title: t("คลัง"), items: [
    { to: "/warehouse", label: t("คลังสินค้า"), icon: "warehouse", perm: Perm.INVENTORY_VIEW, badge: "stock" },
  ] },
  { title: t("หน้าร้าน"), items: [{ to: "/campaigns", label: t("แคมเปญ"), icon: "campaign", perm: Perm.CAMPAIGNS_EDIT }] },
  { title: t("ผู้ดูแลระบบ"), items: [{ to: "/closed-days", label: t("วันหยุดร้าน"), icon: "calendar", perm: Perm.CLOSED_DAYS }, { to: "/payments", label: t("การรับเงิน"), icon: "bank", perm: Perm.PAYMENTS_ACCOUNTS }, { to: "/staff", label: t("พนักงานและสิทธิ์"), icon: "staff", perm: Perm.STAFF_MANAGE }] },
] as const;

export function Layout() {
  const { user, loading, expired, logout, can } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const todo = useQuery({
    queryKey: [KEY.todo], enabled: !!user && !user.must_change_password, refetchInterval: 20_000,
    refetchIntervalInBackground: true,         // a new order rings while another tab or program is in front
    queryFn: async () => unwrap(await api.GET("/api/admin/reports/todo")),
  });
  useArrivals(todo.data);
  // How much waits is in the title too, for when the back office is a tab among others.
  const waiting = (todo.data?.slips_to_check ?? 0) * +can(Perm.PAYMENTS_REVIEW) + (todo.data?.pending_quote ?? 0) * +can(Perm.ORDERS_QUOTE);
  useEffect(() => { document.title = `${waiting ? `(${waiting}) ` : ""}Maehai Admin`; }, [waiting]);
  // Opening a page closes the menu drawer on phones.
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  if (loading) return <p className="ink-muted" style={{ padding: 32 }}>{t("กำลังโหลด…")}</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (user.must_change_password) return <Account />;     // nothing else works until the temporary password is replaced

  const badges = {
    orders: waiting,
    stock: todo.data?.low_stock ?? 0,
  };
  const link = ({ isActive }: { isActive: boolean }) => `nav${isActive ? " nav--on" : ""}`;
  return (
    <>
    {todo.data?.test_mode && <p className="test-banner" role="note">{t("ทดสอบระบบ: เงินทุกยอดเป็นของจำลอง ไม่นับเป็นยอดขาย")}</p>}
    <div className={`adm${menuOpen ? " adm--menu-open" : ""}`}>
      <header className="appbar">
        <button type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="side-menu" aria-label={t("เปิดเมนู")} onClick={() => setMenuOpen((o) => !o)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <Link className="appbar-brand" to="/" aria-label={t("ภาพรวม")}><BrandLogo src={`${import.meta.env.BASE_URL}brand/logo.png`} height={32} alt={t("หมูยอแม่ฮาย")} /></Link>
        <div className="appbar-user">
          <LangSwitch />
          <NavLink to="/account" aria-label={t("บัญชีของฉัน")} className="appbar-who">
            <span className="avatar" aria-hidden="true">{(user.display_name || user.username || "?").trim().charAt(0).toUpperCase()}</span>
            <span className="appbar-name"><b>{user.display_name}</b><span className="xs ink-muted">{label("Role", user.role)}</span></span>
          </NavLink>
          <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm appbar-logout" aria-label={t("ออกจากระบบ")} onClick={() => { if (confirmLeave()) void logout(); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="appbar-logout__ic"><path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" /></svg>
            <span className="appbar-logout__t">{t("ออกจากระบบ")}</span>
          </button>
        </div>
      </header>
      <div className="adm-body">
        <nav className="side" id="side-menu" aria-label={t("เมนูหลัก")}>
          {GROUPS.map((g) => {
            const items = g.items.filter((n) => n.perm === null || can(n.perm));
            if (items.length === 0) return null;
            return (
              <div key={g.title ?? "top"} className="nav-section">
                {g.title && <p className="nav-sep">{g.title}</p>}
                {items.map((n) => {
                  const count = "badge" in n ? badges[n.badge] : 0;
                  return (
                    <NavLink key={n.to} to={n.to} end={"end" in n} className={link}>
                      <Icon name={n.icon} />{n.label}{count > 0 && <span className="pill" aria-label={t("{0} รายการต้องดู", count)}>{count}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <button type="button" className="menu-scrim" aria-label={t("ปิดเมนู")} tabIndex={-1} onClick={() => setMenuOpen(false)} />
        <main className="main">
          {can(Perm.PAYMENTS_REVIEW) && todo.data?.account_change && (
            <div className="notice notice--info" role="note"><p><b>{t("เปลี่ยนบัญชีรับเงินเป็น {0}", todo.data.account_change.account)}</b> {t("โดย {0} เมื่อ {1} ดูที่สลิปว่าเงินเข้าบัญชีไหน", todo.data.account_change.by, showDateTime(todo.data.account_change.at))}</p></div>
          )}
          {!!todo.data?.problems.length && (
            <div className="notice notice--warn" role="alert"><ul className="problems">{todo.data.problems.map((p, i) => (
              <li key={i}>{noticeText(p, lang)}{p.code === "LINE_NOT_SENT" && <> <Link className="bold" to="/failed-messages">{t("ดูข้อความ")}</Link></>}</li>
            ))}</ul></div>
          )}
          <Outlet />
        </main>
      </div>
      <Toasts />
      {expired && <SessionExpired />}
    </div>
    </>
  );
}

import { Perm } from "@maehai/api-client";
import "@maehai/ui/styles.css";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Navigate, Route, RouterProvider, createBrowserRouter, createRoutesFromElements } from "react-router-dom";
import { Layout } from "./components/Layout";
import { t } from "./i18n";
import { ApiError } from "./lib/api";
import { AuthProvider } from "./lib/auth";
import { toast } from "./lib/toast";
import { Account } from "./pages/Account";
import { Categories } from "./pages/Categories";
import { Warehouse } from "./pages/Warehouse";
import { NewSlipPage } from "./pages/warehouse/NewSlip";
import { SlipPage } from "./pages/warehouse/SlipPage";
import { Promotions } from "./pages/Promotions";
import { Staff } from "./pages/Staff";
import { RequirePermission } from "./components/RequirePermission";
import { Campaigns } from "./pages/Campaigns";
import { CampaignEditor } from "./pages/CampaignEditor";
import { Coupons } from "./pages/Coupons";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";
import { OrderDetail } from "./pages/OrderDetail";
import { NewOrder } from "./pages/NewOrder";
import { Orders } from "./pages/Orders";
import { ClosedDays } from "./pages/ClosedDays";
import { CustomerPage, Customers } from "./pages/Customers";
import { FailedMessages } from "./pages/FailedMessages";
import { PaymentAccounts } from "./pages/PaymentAccounts";
import { Products } from "./pages/Products";

// The icon path depends on the base (/admin/ in Docker), so the link is added here rather than in index.html.
for (const [rel, sizes, file] of [["icon", "32x32", "icon-32.png"], ["apple-touch-icon", "180x180", "apple-icon.png"]] as const) {
  const link = document.createElement("link");
  link.rel = rel;
  link.sizes = sizes;
  link.type = "image/png";
  link.href = `${import.meta.env.BASE_URL}brand/${file}`;
  document.head.appendChild(link);
}

// Answers with a clear page when there is no connection (public/sw.js). Not while developing: it would stay behind on localhost.
if (import.meta.env.PROD && "serviceWorker" in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: { queries: {
    staleTime: 10_000, refetchOnWindowFocus: true,
    retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status < 500),     // a refusal stays a refusal
  } },
  // Everything staff change says so. A mutation gives its own words in meta.done, or false when the page itself shows the result.
  mutationCache: new MutationCache({
    onSuccess: (_data, _vars, _ctx, mutation) => {
      const done = mutation.meta?.done;
      if (done !== false) toast(typeof done === "string" ? done : t("บันทึกแล้ว"));
    },
  }),
});

// A data router, because only it can hold back a page change while a form has unsaved text (lib/unsaved.ts).
const router = createBrowserRouter(createRoutesFromElements(
  <>
    <Route path="/login" element={<Login />} />
    <Route element={<Layout />}>
      <Route index element={<Dashboard />} />
      <Route path="orders" element={<RequirePermission perm={Perm.ORDERS_VIEW}><Orders /></RequirePermission>} />
      <Route path="orders/new" element={<RequirePermission perm={Perm.ORDERS_CREATE}><NewOrder /></RequirePermission>} />
      <Route path="orders/:number" element={<RequirePermission perm={Perm.ORDERS_VIEW}><OrderDetail /></RequirePermission>} />
      <Route path="customers" element={<RequirePermission perm={Perm.CUSTOMERS_VIEW}><Customers /></RequirePermission>} />
      <Route path="customers/:number" element={<RequirePermission perm={Perm.CUSTOMERS_VIEW}><CustomerPage /></RequirePermission>} />
      <Route path="products" element={<RequirePermission perm={Perm.CATALOG_VIEW}><Products /></RequirePermission>} />
      <Route path="inventory" element={<Navigate to="/warehouse?tab=stock" replace />} />
      <Route path="warehouse" element={<RequirePermission perm={Perm.INVENTORY_VIEW}><Warehouse /></RequirePermission>} />
      <Route path="warehouse/documents/:number" element={<RequirePermission perm={Perm.INVENTORY_VIEW}><SlipPage /></RequirePermission>} />
      <Route path="warehouse/new/:kind" element={<RequirePermission perm={Perm.INVENTORY_VIEW}><NewSlipPage /></RequirePermission>} />
      <Route path="categories" element={<RequirePermission perm={Perm.CATALOG_VIEW}><Categories /></RequirePermission>} />
      <Route path="promotions" element={<RequirePermission perm={Perm.CATALOG_VIEW}><Promotions /></RequirePermission>} />
      <Route path="coupons" element={<RequirePermission perm={Perm.COUPONS_VIEW}><Coupons /></RequirePermission>} />
      <Route path="campaigns" element={<RequirePermission perm={Perm.CAMPAIGNS_EDIT}><Campaigns /></RequirePermission>} />
      <Route path="campaigns/new" element={<RequirePermission perm={Perm.CAMPAIGNS_EDIT}><CampaignEditor /></RequirePermission>} />
      <Route path="campaigns/:id" element={<RequirePermission perm={Perm.CAMPAIGNS_EDIT}><CampaignEditor /></RequirePermission>} />
      <Route path="payments" element={<RequirePermission perm={Perm.PAYMENTS_ACCOUNTS}><PaymentAccounts /></RequirePermission>} />
      <Route path="closed-days" element={<RequirePermission perm={Perm.CLOSED_DAYS}><ClosedDays /></RequirePermission>} />
      <Route path="failed-messages" element={<RequirePermission perm={Perm.SYSTEM_HEALTH}><FailedMessages /></RequirePermission>} />
      <Route path="staff" element={<RequirePermission perm={Perm.STAFF_MANAGE}><Staff /></RequirePermission>} />
      <Route path="account" element={<Account />} />
    </Route>
  </>,
), { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);

import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { ADMIN, API, SHOP } from "./ports";

const ROOT = path.resolve(__dirname, "..");

// Same settings for every server in the run. Rate limits are off because the suite places many orders from one address.
const env = {
  ...process.env,
  PROMPTPAY_ID: "0812345678",
  RATE_LIMIT_ENABLED: "0",
  DJANGO_DEBUG: "1",
  NEXT_PUBLIC_API_URL: API,
  API_URL: API,
  VITE_API_URL: API,
  CORS_ORIGINS: `${SHOP},${ADMIN}`,
  PUBLIC_SHOP_URL: SHOP,
  PUBLIC_API_URL: API,
  ADMIN_URL: ADMIN,
  API_BIND: API.replace("http://", ""),
};

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,          // the flow test builds on the order the previous test created
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: SHOP, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /shop\.spec\.ts|flow\.spec\.ts|english\.spec\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /staff\.spec\.ts|admin\.spec\.ts/ },
  ],
  webServer: [
    { command: "sh ./prepare.sh", cwd: __dirname, url: `${API}/api/health`, env, timeout: 180_000, reuseExistingServer: false },
    { command: `pnpm --filter @maehai/shop exec next dev -p ${new URL(SHOP).port}`, cwd: ROOT, url: SHOP, env, timeout: 180_000, reuseExistingServer: false },
    { command: `pnpm --filter @maehai/admin exec vite --port ${new URL(ADMIN).port} --strictPort`, cwd: ROOT, url: ADMIN, env, timeout: 180_000, reuseExistingServer: false },
  ],
});

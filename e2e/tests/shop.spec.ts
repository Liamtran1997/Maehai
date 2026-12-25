import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

/** True when the page is wider than the phone screen (a horizontal scrollbar). Must be false on every page. */
async function hasSideScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}

test("home page: products, footer policy links, no sideways scroll on a phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /หมูยอต้นตำรับเมืองอุบลฯ/ })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "นโยบายความเป็นส่วนตัว" })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "เงื่อนไขการสั่งซื้อ" })).toBeVisible();
  expect(await hasSideScroll(page)).toBe(false);
});

for (const path of ["/products", "/products/moo-yo-black-pepper", "/cart", "/checkout", "/track", "/privacy", "/terms"]) {
  test(`no sideways scroll on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("body")).toBeVisible();
    expect(await hasSideScroll(page)).toBe(false);
  });
}

// ---- phone layout and the installed app (docs/specs/mobile-app.md)
test("the bars at the bottom never cover the end of the page", async ({ page }) => {
  for (const [path, bar] of [["/", ".tabbar"], ["/products/moo-yo-black-pepper", ".buybar"]] as const) {
    await page.goto(path);
    await expect(page.locator(bar)).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const box = async (s: string) => (await page.locator(s).boundingBox())!;
    await expect.poll(async () => { const end = await box(".footer-legal"); return end.y + end.height <= (await box(bar)).y; }).toBe(true);
  }
});

test("on a computer the product photo stops before the related products", async ({ page }) => {
  await page.setViewportSize({ width: 1575, height: 869 });
  await page.goto("/products/naem-pork");
  await expect(page.locator(".pdp-rel")).toBeVisible();
  const overlap = await page.evaluate(async () => {
    const at = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    let worst = -Infinity;
    for (let y = 0; y < document.documentElement.scrollHeight; y += 40) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
      worst = Math.max(worst, at(".pdp-gallery").bottom - at(".pdp-rel").top);
    }
    return worst;
  });
  expect(overlap).toBeLessThanOrEqual(0);
});

test("a delivery address is chosen from lists and brings its postal code", async ({ page }) => {
  await page.goto("/products/naem-pork");
  await page.getByRole("button", { name: "เพิ่มลงตะกร้า", exact: true }).click();
  await page.goto("/checkout");
  await page.getByRole("radio", { name: "พัสดุถึงบ้าน" }).check();
  await expect(page.getByLabel("อำเภอ/เขต")).toBeDisabled();                       // a province first
  await page.getByRole("button", { name: "ยืนยันคำสั่งซื้อ" }).click();
  for (const text of ["เลือกจังหวัด", "เลือกอำเภอหรือเขต", "เลือกตำบลหรือแขวง"]) await expect(page.getByText(text, { exact: true })).toBeVisible();

  await page.getByLabel("จังหวัด").fill("อุบล");
  await page.getByRole("option", { name: "อุบลราชธานี" }).click();
  await page.getByLabel("อำเภอ/เขต").fill("warin");                                  // the English name finds it too
  await page.keyboard.press("Enter");
  await page.getByLabel("ตำบล/แขวง").fill("บุ่งหวาย");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("รหัสไปรษณีย์")).toHaveValue("34310");
  await expect(page.getByText("เลือกจังหวัด", { exact: true })).toHaveCount(0);

  await page.reload();                                                                // kept, like the rest of the form
  await expect(page.getByLabel("ตำบล/แขวง")).toHaveValue("บุ่งหวาย");
  await page.getByLabel("จังหวัด").fill("กรุงเทพ");                                     // another province: what was under it goes
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("รหัสไปรษณีย์")).toHaveValue("");
  await expect(page.getByLabel("ตำบล/แขวง")).toBeDisabled();

  await page.getByRole("button", { name: "ไม่พบที่อยู่ของฉัน พิมพ์เอง" }).click();          // the list can be behind: that must not stop an order
  await page.getByLabel("อำเภอ/เขต").fill("อำเภอใหม่");
  await page.getByLabel("ตำบล/แขวง").fill("ตำบลใหม่");
  await page.getByLabel("รหัสไปรษณีย์").fill("10999");
  await page.getByLabel("บ้านเลขที่ ซอย ถนน").fill("1");
  await page.getByLabel("ชื่อผู้รับ").fill("ทดสอบ");
  await page.getByLabel("เบอร์โทรศัพท์").fill("0812345678");
  await page.getByRole("checkbox").last().check();
  await page.getByRole("button", { name: "ยืนยันคำสั่งซื้อ" }).click();
  await page.waitForURL(/\/orders\/MH-/);
});

test("checkout has no tab bar over the order button", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page.locator("body")).toBeVisible();
  await expect(page.locator(".tabbar")).toHaveCount(0);
});

test("the shop can be installed, in either language, with every icon in place", async ({ page, request }) => {
  for (const [path, start] of [["/", "/"], ["/en", "/en"]]) {
    await page.goto(path);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const app = await (await request.get(href!)).json();
    expect([app.id, app.start_url, app.display]).toEqual(["/", start, "standalone"]);
    for (const icon of app.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  }
});

test("without a connection: a clear page in the visitor's language, never an old one", async ({ page, request }) => {
  // The real sw.js and offline pages on a server this test can switch off. Pretending to be offline does not reliably reach
  // a service worker, and the shop only starts it when built for real, while the suite runs the development server.
  const files: Record<string, { type: string; body: Buffer }> = {
    "/sw.js": { type: "text/javascript", body: readFileSync(path.resolve(__dirname, "../../apps/shop/public/sw.js")) },
    "/brand/logo.png": { type: "image/png", body: await (await request.get("/brand/logo.png")).body() },
  };
  for (const u of ["/th/offline.html", "/en/offline.html"]) files[u] = { type: "text/html; charset=utf-8", body: await (await request.get(u)).body() };
  const server = createServer((req, res) => {
    const f = files[req.url!] ?? { type: "text/html", body: Buffer.from("<h1>open</h1>") };
    res.writeHead(200, { "Content-Type": f.type }).end(f.body);
  });
  const start = (port: number) => new Promise<void>((done) => server.listen(port, "localhost", done));
  const stop = () => new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); });
  await start(0);
  const { port } = server.address() as AddressInfo;
  const at = `http://localhost:${port}`;

  await page.goto(at);
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await stop();
  await page.goto(`${at}/products`);
  await expect(page.getByRole("heading", { name: "ไม่มีอินเทอร์เน็ต" })).toBeVisible();
  await page.goto(`${at}/en/products`);
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
  await start(port);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "open" })).toBeVisible();
  await stop();
});

test("privacy and terms pages are reachable and marked as draft", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "นโยบายความเป็นส่วนตัว" })).toBeVisible();
  await expect(page.getByText("ฉบับร่าง")).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "เงื่อนไขการสั่งซื้อ" })).toBeVisible();
});

test("catalog filter and search", async ({ page }) => {
  await page.goto("/products?category=naem");
  await expect(page.getByText("แหนมหมู", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("หมูยอพริกไทยดำ")).toHaveCount(0);
});

test("from the list into the cart, type how many, remove it and take that back", async ({ page }) => {
  await page.goto("/products?category=naem");
  await page.getByRole("button", { name: /^ใส่ตะกร้า แหนมหมู ฿/ }).click();
  await expect(page).toHaveURL(/category=naem/);                                 // it did not open the product
  await page.goto("/cart");
  const quantity = page.getByRole("textbox", { name: "จำนวน" });
  await expect(quantity).toHaveValue("1");
  await quantity.fill("30");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("30");
  await page.reload();
  await expect(quantity).toHaveValue("30");
  await page.getByRole("button", { name: "ลบ แหนมหมู ออกจากตะกร้า" }).click();
  await expect(page.getByText("ยังไม่มีสินค้าในตะกร้า")).toBeVisible();
  await page.getByRole("button", { name: "เลิกทำ" }).click();
  await expect(quantity).toHaveValue("30");
});

test("a product with sizes says from what price, and opens instead", async ({ page }) => {
  await page.goto("/products?category=moo-yo");
  const card = page.locator(".mh-card", { hasText: "หมูยอพริกไทยดำ" });
  await expect(card.getByText("เริ่มต้น")).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
});

test("one address that opens page after page is asked to wait, others are not", async ({ request }) => {
  const open = (from: string, path = "/th") => request.get(path, { maxRedirects: 0, headers: { "X-Forwarded-For": from } });
  for (let i = 0; i < 240; i += 40) {
    for (const r of await Promise.all(Array.from({ length: 40 }, () => open("203.0.113.9")))) expect(r.status()).toBe(308);
  }
  const refused = await open("203.0.113.9", "/en/products");
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  expect(await refused.text()).toContain("Too many pages at once");
  expect((await open("203.0.113.10")).status()).toBe(308);
});

test("unknown product shows not found, not a crash", async ({ page }) => {
  const r = await page.goto("/products/ไม่มีสินค้านี้");
  expect(r?.status()).toBe(404);
});

// ---- usage statistics: nothing is measured unless the visitor agrees (docs/specs/web-analytics.md)
// navigator.sendBeacon bodies are not visible to Playwright, so the page records what it is asked to send.
async function watchBeacons(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __beacons: { url: string; body: string }[] };
    w.__beacons = [];
    const orig = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      void Promise.resolve(data instanceof Blob ? data.text() : String(data ?? "")).then((body) => w.__beacons.push({ url: String(url), body }));
      return orig(url, data);
    };
  });
}
const beacons = (page: import("@playwright/test").Page, part: string) =>
  page.evaluate((p) => (window as unknown as { __beacons: { url: string; body: string }[] }).__beacons.filter((b) => b.url.includes(p)), part);

test.describe("usage statistics and consent", () => {
  test("saying no sends no usage events", async ({ page }) => {
    await watchBeacons(page);
    await page.goto("/products/moo-yo-black-pepper");
    await page.getByRole("button", { name: "ไม่อนุญาต" }).click();
    await page.getByRole("button", { name: "เพิ่มลงตะกร้า" }).click();
    await expect(page.getByText(/เพิ่ม .* ลงตะกร้าแล้ว/)).toBeVisible();
    await page.waitForTimeout(4000);                                        // longer than the batching delay
    expect(await beacons(page, "/api/analytics/events")).toEqual([]);
    expect((await beacons(page, "/api/analytics/consent")).map((b) => JSON.parse(b.body))).toEqual([{ choice: "deny" }]);   // only the answer is counted
    expect(await page.evaluate(() => localStorage.getItem("maehai.vid"))).toBeNull();   // no visitor id was made
    await page.reload();
    await expect(page.locator(".consent")).toHaveCount(0);   // and it does not ask again
  });

  test("saying yes sends page views and cart events, with no personal data", async ({ page }) => {
    await watchBeacons(page);
    await page.goto("/products/moo-yo-black-pepper");
    await page.getByRole("button", { name: "อนุญาต", exact: true }).click();
    await page.getByRole("button", { name: "เพิ่มลงตะกร้า" }).click();
    await page.waitForFunction(() => (window as unknown as { __beacons: { url: string }[] }).__beacons.some((b) => b.url.includes("/api/analytics/events")), null, { timeout: 10000 });
    const sent = await beacons(page, "/api/analytics/events");
    const events = sent.flatMap((b) => JSON.parse(b.body) as { kind: string; v: string }[]);
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("page_view");
    expect(kinds).toContain("product_view");
    expect(kinds).toContain("add_to_cart");
    expect(events.every((e) => /^[a-f0-9]{32}$/.test(e.v))).toBe(true);
    // The visitor's random id is left out: now and then it has ten digits in a row and looks like a phone number.
    expect(sent.map((b) => b.body.replace(/"v":"[0-9a-f]{32}"/g, "")).join("")).not.toMatch(/\d{9,10}|\?|token/);   // no phone numbers, no query strings or tokens
    expect(kinds.filter((k) => k === "page_view")).toHaveLength(1);        // one page, one view
  });

  test("a browser that sends Global Privacy Control is not asked and not measured", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    await watchBeacons(page);
    await page.goto("/products/moo-yo-black-pepper");
    await expect(page.locator(".consent")).toHaveCount(0);
    await page.getByRole("button", { name: "เพิ่มลงตะกร้า" }).click();
    await page.waitForTimeout(4000);
    expect(await beacons(page, "/api/analytics/")).toEqual([]);
  });

  test("the privacy page shows the choice and lets the visitor change it", async ({ page }) => {
    await page.goto("/privacy");
    await page.locator(".consent").getByRole("button", { name: "อนุญาต", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("อนุญาต");          // the settings follow the banner
    await page.getByRole("button", { name: "ไม่อนุญาต" }).click();
    await expect(page.getByRole("status")).toContainText("ไม่อนุญาต");
    expect(await page.evaluate(() => localStorage.getItem("maehai.vid"))).toBeNull();
  });
});

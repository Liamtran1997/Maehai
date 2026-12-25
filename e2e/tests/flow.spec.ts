import { expect, test } from "@playwright/test";
import path from "node:path";

// One customer order from the shop, through payment, to the owner confirming it in the back office.
// Serial: each step needs the order the previous one created.
test.describe.configure({ mode: "serial" });

const SLIP = { name: "slip.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") };
const ADMIN = "http://localhost:5173";   // the back office runs on its own port
let orderNumber = "";
let orderUrl = "";

test("customer adds a product to the cart", async ({ page }) => {
  await page.goto("/products/moo-yo-black-pepper");
  await page.getByRole("button", { name: "เพิ่มลงตะกร้า" }).click();
  await expect(page.getByText(/เพิ่ม .* ลงตะกร้าแล้ว/)).toBeVisible();
});

test("customer checks out: consent is required, then the order and PromptPay QR appear", async ({ page }) => {
  // each test has a fresh browser, so the cart must be filled again here
  await page.goto("/products/moo-yo-black-pepper");
  await page.getByRole("button", { name: "เพิ่มลงตะกร้า" }).click();
  await page.goto("/checkout");
  await page.getByLabel("ชื่อผู้รับ").fill("ทดสอบ อีทูอี");
  await page.getByLabel("เบอร์โทรศัพท์").fill("081-234-5678");
  const submit = page.getByRole("button", { name: "ยืนยันคำสั่งซื้อ" });
  await submit.click();                                      // no consent yet: it says so and stays here
  await expect(page.getByText("ติ๊กยอมรับเงื่อนไขก่อนสั่งซื้อ")).toBeVisible();
  await page.getByRole("checkbox").last().check();
  await submit.click();
  await page.waitForURL(/\/orders\/MH-/);
  orderUrl = page.url();
  orderNumber = new URL(orderUrl).pathname.split("/").pop()!;
  await expect(page.getByText("ชำระผ่าน PromptPay")).toBeVisible();
  await expect(page.getByRole("img", { name: /QR PromptPay/ })).toBeVisible();
  await expect(page.getByText("฿85.00").first()).toBeVisible();
});

test("customer uploads the transfer slip", async ({ page }) => {
  await page.goto(orderUrl);
  await page.locator("#slip").setInputFiles({ ...SLIP, name: path.basename(SLIP.name) });
  await expect(page.getByRole("img", { name: "รูปสลิปที่เลือก" })).toBeVisible();      // seen before it is sent
  await page.getByRole("button", { name: "ส่งสลิป" }).click();
  await expect(page.getByText("ร้านได้รับสลิปแล้ว")).toBeVisible();
});

test("owner signs in, finds the order, and confirms the payment", async ({ page }) => {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("ชื่อผู้ใช้").fill("owner");
  await page.getByLabel("รหัสผ่าน").fill("E2e-owner-pass-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("heading", { name: "ภาพรวม" })).toBeVisible();

  await page.goto(`${ADMIN}/orders/${orderNumber}`);
  await expect(page.getByRole("img", { name: "สลิปการโอน" })).toBeVisible();   // staff can see the slip
  await page.getByRole("button", { name: "ยืนยันการชำระเงิน" }).click();
  await page.getByRole("button", { name: "ได้รับเงินแล้ว" }).click();            // asked once more: it cannot be undone
  await expect(page.getByText("ยืนยันแล้ว")).toBeVisible();
});

test("customer sees the order as paid", async ({ page }) => {
  await page.goto(orderUrl);
  await expect(page.getByText("ชำระแล้ว").first()).toBeVisible();
});

test("staff pack it and say it is ready; the customer finds it by number, sees that, and orders the same again", async ({ page }) => {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("ชื่อผู้ใช้").fill("owner");
  await page.getByLabel("รหัสผ่าน").fill("E2e-owner-pass-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("heading", { name: "ภาพรวม" })).toBeVisible();
  await page.goto(`${ADMIN}/orders/${orderNumber}`);
  await page.getByRole("button", { name: "เริ่มจัดเตรียม" }).click();
  await page.getByRole("button", { name: "พร้อมรับที่ร้าน แจ้งลูกค้า" }).click();
  await expect(page.getByText("โทรแจ้งว่าของพร้อมรับแล้ว")).toBeVisible();      // this customer has not connected LINE

  await page.goto("/track");
  await page.getByLabel("เลขที่สั่งซื้อ").fill(orderNumber);
  await page.getByLabel("เบอร์โทรศัพท์ที่ใช้สั่ง").fill("0812345678");
  await page.getByRole("button", { name: "ค้นหา", exact: true }).click();
  await page.waitForURL(/\/orders\/MH-/);
  await expect(page.getByText("สินค้าพร้อมให้รับแล้ว")).toBeVisible();

  await page.goto("/track");                                                       // now this device knows the order
  await expect(page.getByRole("heading", { name: "คำสั่งซื้อล่าสุดบนเครื่องนี้" })).toBeVisible();
  await page.getByRole("button", { name: "สั่งซ้ำ" }).click();
  await page.getByRole("link", { name: "ดูตะกร้า" }).click();
  await expect(page.getByText("หมูยอพริกไทยดำ").first()).toBeVisible();
});

test("an order that comes in shows up in the back office by itself", async ({ page, request }) => {
  const api = "http://localhost:8000";
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("ชื่อผู้ใช้").fill("owner");
  await page.getByLabel("รหัสผ่าน").fill("E2e-owner-pass-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("heading", { name: "ภาพรวม" })).toBeVisible();
  await page.goto(`${ADMIN}/orders`);
  await expect(page.getByRole("link", { name: orderNumber }).first()).toBeAttached();
  await page.waitForResponse((r) => r.url().includes("/reports/todo") && r.ok());    // from here on, anything is news
  const { earliest_date } = await (await request.get(`${api}/api/shipping/schedule`)).json();
  const placed = await request.post(`${api}/api/orders`, { data: { items: [{ sku: "moo-yo-black-pepper-2", quantity: 1 }], customer_name: "ลูกค้าใหม่", phone: "0899999999",
    shipping_method: "pickup-srinarong", requested_date: earliest_date, accepted_terms: true } });
  const { number } = await placed.json();
  await expect(page.getByRole("link", { name: `คำสั่งซื้อใหม่ ${number}` })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".order-card", { hasText: number })).toBeVisible();       // a phone shows each order as a card
});

test("on a phone no list of the back office has to be scrolled sideways", async ({ page }) => {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("ชื่อผู้ใช้").fill("owner");
  await page.getByLabel("รหัสผ่าน").fill("E2e-owner-pass-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("heading", { name: "ภาพรวม" })).toBeVisible();
  for (const path of ["/products", "/staff", "/categories", "/coupons", "/promotions", "/campaigns", "/warehouse?tab=docs", "/warehouse?tab=report"]) {
    await page.goto(ADMIN + path);
    await expect(page.locator(".mh-tablewrap--cards td").first()).toBeVisible();
    const wide = await page.locator(".mh-tablewrap--cards").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
    expect(wide, path).toBe(0);
  }
});

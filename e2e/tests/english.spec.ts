import { expect, test } from "@playwright/test";

// English shop (docs/specs/english.md). Thai is the default whatever the browser's language is.
test.use({ locale: "en-US" });

test("the shop opens in Thai even on an English phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "th");
  await expect(page.getByRole("link", { name: "เลือกซื้อสินค้า" })).toBeVisible();
});

test("switching keeps the page and its search", async ({ page }) => {
  await page.goto("/products?category=moo-yo");
  await page.locator(".langsw").getByRole("link", { name: "EN" }).click();
  await expect(page).toHaveURL(/\/en\/products\?category=moo-yo$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Our products" })).toBeVisible();
  await page.locator(".langsw").getByRole("link", { name: "TH" }).click();
  await expect(page).toHaveURL(/:\d+\/products\?category=moo-yo$/);
});

test("the language links keep the search before the page's script has loaded", async ({ request }) => {
  const html = await (await request.get("/products?category=moo-yo")).text();
  expect(html).toContain('href="/en/products?category=moo-yo"');
});

for (const path of ["", "/products", "/products/moo-yo-black-pepper", "/cart", "/checkout", "/track", "/privacy", "/terms"]) {
  test(`no sideways scroll on /en${path}`, async ({ page }) => {
    await page.goto(`/en${path}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("an English customer orders from start to end, with a cart started in Thai", async ({ page }) => {
  await page.goto("/products/moo-yo-black-pepper");
  await page.getByRole("button", { name: /เพิ่มลงตะกร้า/ }).first().click();
  await page.goto("/en/cart");
  await expect(page.getByText("Black Pepper Moo Yo").first()).toBeVisible();     // the name follows the language
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await page.locator('input[name="method"][value="pickup-srinarong"]').check();
  await page.getByLabel("Name", { exact: true }).fill("Jane");
  await page.getByLabel(/Phone number/).fill("0812345678");
  await expect(page.getByText(/Both documents are in Thai/)).toBeVisible();
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/en\/orders\/.+\?t=/);
  await expect(page.getByText("Pay with PromptPay")).toBeVisible();
  await expect(page.getByText(/Black Pepper Moo Yo/)).toBeVisible();
});

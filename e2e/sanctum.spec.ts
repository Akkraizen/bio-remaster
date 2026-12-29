import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.addInitScript(() => {
    sessionStorage.setItem("session_initialized", "true");
    localStorage.setItem("locale", "en");
    localStorage.setItem("preferences", JSON.stringify({ setupCompleted: true, motion: "reduced", soundEnabled: false }));
  });
});

const door = (page: Page, id: string) => page.locator(`.hall[data-id="${id}"]`);
const back = (page: Page) => page.getByRole("button", { name: "Back to Sanctum" });

test("opens the engineer site behind its door without a reload", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => Object.assign(window, { kept: true }));
  await door(page, "core").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/core\/entrypoint$/);
  await expect(page.locator(".page-container")).toHaveCount(1);

  await page.locator(".navbar-nav").getByText("Core.File", { exact: true }).click();
  await expect(page.locator(".bio-section")).toBeVisible();
  await back(page).click();
  await expect(page.locator("#temple")).toBeVisible();
  await expect(page.locator(".app-container")).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/core\/file$/);
  await expect(page.locator(".bio-section")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/core\/entrypoint$/);
  await expect(page.locator(".hero-section")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#temple")).toBeVisible();
  expect(await page.evaluate(() => "kept" in window)).toBe(true);
});

test("opens a hall by its address and returns on Escape", async ({ page }) => {
  await page.goto("/e4/e5/Nf3");
  await expect(page.locator("#board")).toBeVisible();
  await expect(page).toHaveTitle(/Chess/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#temple")).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("keeps site hotkeys out of the entrance", async ({ page }) => {
  await page.goto("/core/entrypoint");
  await back(page).click();
  await expect(page.locator("#temple")).toBeVisible();
  await page.keyboard.press("Backquote");
  await page.keyboard.press("Control+k");
  await expect(page.locator(".terminal, .palette-input")).toHaveCount(0);
});

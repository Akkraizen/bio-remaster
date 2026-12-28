import { expect, openPage, runCommand, test } from "./fixtures.ts";

const stats = { ok: true, visitors: 50, counts: { cat: 2, vim: 25 } };

test.describe("progress transfer", () => {
  test.use({ site: { locale: "en", motion: "reduced", achievements: ["cat", "vim"] } });

  test("exports a code that another device restores by link", async ({ page }) => {
    await page.route("**/api/achievements", (route) => route.fulfill({ json: stats }));
    await openPage(page, "/core/entrypoint");
    await page.locator(".cyber-settings [aria-haspopup]").click();
    await expect(page.locator(".secrets-list")).toContainText("4%");
    await page.getByRole("button", { name: "Show code" }).click();
    await expect(page.locator(".transfer-qr svg")).toBeVisible();
    const code = await page.locator(".transfer-code").innerText();

    await page.evaluate(() => localStorage.setItem("achievements", '["sudo"]'));
    await page.goto(`/core/file#restore=${code}`);
    await expect(page.locator(".transfer-input")).toHaveValue(code);
    await expect(page).toHaveURL(/\/core\/file$/);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator(".transfer-result")).toContainText("Achievements added: 2");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("achievements")!))).toEqual(["sudo", "cat", "vim"]);
  });
});

test("shows the snake leaderboard", async ({ page }) => {
  await page.route("**/api/snake", (route) => route.fulfill({ json: { ok: true, top: [{ name: "NEO", score: 21 }] } }));
  await openPage(page, "/core/entrypoint");
  await page.keyboard.press("Backquote");
  await runCommand(page, "snake top");
  await expect(page.locator(".terminal-screen")).toContainText("NEO");
  await runCommand(page, "snake submit neo");
  await expect(page.locator(".terminal-screen")).toContainText("no run to publish");
});

test("reports an uncaught error once", async ({ page }) => {
  const reports: Record<string, string>[] = [];
  await page.route("**/api/error", (route) => {
    reports.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await openPage(page, "/core/entrypoint");
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++) setTimeout(() => { throw new Error("e2e boom"); });
  });
  await expect.poll(() => reports.length).toBe(1);
  expect(reports[0]).toMatchObject({ message: "Error: e2e boom", path: "/core/entrypoint" });
});

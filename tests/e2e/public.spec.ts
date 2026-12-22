import { expect, test } from "@playwright/test";

test("marketing page shows hero, logo and sign-in call to action", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /create your zone\. change your world\./i }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /join the pilot/i }).first()).toBeVisible();
  await expect(page.getByAltText(/zonbify — create your zone/i)).toBeVisible();
});

test("marketing navigation reaches safety and roadmap sections", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#safety")).toBeVisible();
  await expect(page.locator("#roadmap")).toBeVisible();
  await expect(page.getByText(/Planned in Phase 2/i).first()).toBeVisible();
});

test("sign-in page renders without a mock login and links home", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByRole("heading", { name: /sign in to your zone/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /continue with google/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /back to home/i })).toBeVisible();
});

test("unknown route shows the custom 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: /this page wandered off/i })).toBeVisible();
});

test("protected app route redirects to sign in", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/signin/);
});

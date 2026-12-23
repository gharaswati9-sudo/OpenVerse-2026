import {
  test as base,
  expect as baseExpect,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { newSignedInPage, Phase2Db, type SeededUser } from "./phase2-db";

/**
 * Shared fixtures for the Phase 2 E2E specs. Every test gets its own DB helper
 * (connecting to TEST_DATABASE_URL and cleaning up seeded rows afterwards) and
 * a longer expect timeout because the remote dev database adds latency.
 */
export const expect = baseExpect.configure({ timeout: 30_000 });

export const test = base.extend<{ db: Phase2Db }>({
  db: async ({}, provide) => {
    const db = new Phase2Db();
    await db.connect();
    await provide(db);
    await db.cleanup();
  },
});

export function appBaseUrl(): string {
  return test.info().project.use.baseURL ?? "http://localhost:3000";
}

export async function openAs(
  browser: Browser,
  user: SeededUser,
  options: {
    geolocation?: { latitude: number; longitude: number };
    timezoneId?: string;
  } = {},
): Promise<{ context: BrowserContext; page: import("@playwright/test").Page }> {
  return newSignedInPage(browser, appBaseUrl(), user, options);
}

/** Built-in city option in a CityPicker result list (always present, no external geocoder needed). */
export function builtInCityOption(page: import("@playwright/test").Page, name: string) {
  return page
    .locator(".city-results .city-result")
    .filter({ hasText: "built-in list" })
    .filter({ hasText: new RegExp(name, "i") })
    .first();
}

export async function searchCity(
  page: import("@playwright/test").Page,
  query: string,
): Promise<void> {
  const input = page.getByPlaceholder("Search city or area, e.g. Bengaluru");
  await input.fill(query);
  await input.press("Enter");
}

export async function chooseBuiltInCity(
  page: import("@playwright/test").Page,
  name = "Bengaluru",
): Promise<void> {
  await searchCity(page, name);
  await builtInCityOption(page, name).click();
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Navigate and wait for the client bundle to settle before clicking a control
 * rendered by a client component. `next dev` compiles routes on demand and
 * remote data adds latency, so an immediate click can otherwise land before
 * React hydrates the server-rendered HTML.
 */
export async function gotoReady(
  page: import("@playwright/test").Page,
  path: string,
): Promise<import("@playwright/test").Response | null> {
  const response = await page.goto(path);
  await page.waitForLoadState("networkidle");
  return response;
}

/** Accept the next window.confirm dialog raised on the page. */
export function acceptNextDialog(page: import("@playwright/test").Page): void {
  page.once("dialog", (dialog) => void dialog.accept());
}

import {
  expect,
  gotoReady,
  openAs,
  searchCity,
  builtInCityOption,
  test,
} from "./helpers/phase2-fixtures";

const SKIP_REASON = "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.";

test.describe("Phase 2 Safety", () => {
  test("reporting and blocking hide profiles and discovery, and Settings can unblock", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(300_000);
    const reporter = await db.createUser("reporter", `Reporter ${db.runId}`);
    const reported = await db.createUser("reported", `Reported ${db.runId}`);
    const neutral = await db.createUser("neutral", `Neutral ${db.runId}`);
    const reportedZoneName = `Blocked Bazaar ${db.runId}`;
    const neutralZoneName = `Open Orchard ${db.runId}`;
    await db.createZone(reported.id, {
      name: reportedZoneName,
      slug: `blocked-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    await db.createZone(neutral.id, {
      name: neutralZoneName,
      slug: `open-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });

    const reporterSession = await openAs(browser, reporter);
    const reportedSession = await openAs(browser, reported);
    try {
      const page = reporterSession.page;
      const nearby = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Zones nearby", exact: true }) });

      // Baseline: before blocking, both public Zones are discoverable.
      await gotoReady(page, "/radar");
      await page.getByRole("button", { name: "Change area" }).click();
      await searchCity(page, "Bengaluru");
      await builtInCityOption(page, "Bengaluru").click();
      await expect(page.getByRole("heading", { name: "Zones nearby", exact: true })).toBeVisible();
      await expect(nearby.getByRole("heading", { name: reportedZoneName })).toBeVisible();
      await expect(nearby.getByRole("heading", { name: neutralZoneName })).toBeVisible();

      // Report from the public profile; duplicates of an open report are refused.
      await gotoReady(page, `/u/${reported.username}`);
      await expect(
        page.getByRole("heading", { level: 1, name: reported.displayName }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Report", exact: true }).click();
      const reportForm = page.getByRole("form", { name: "Report form" });
      await reportForm.getByLabel("Reason").selectOption("spam");
      await reportForm
        .getByLabel("What happened? (optional)")
        .fill("Posting the same advert repeatedly.");
      await reportForm.getByRole("button", { name: "Send report" }).click();
      await expect(
        reportForm.getByText(
          "Report received. Your identity stays hidden from the person you reported.",
        ),
      ).toBeVisible();
      await reportForm.getByRole("button", { name: "Send report" }).click();
      await expect(reportForm.getByRole("alert")).toHaveText(
        "You already have an open report for this.",
      );
      await reportForm.getByRole("button", { name: "Close" }).click();

      const reportRows = await db.query<{ reason: string; status: string; target_type: string }>(
        "SELECT reason, status, target_type FROM reports WHERE reporter_id = $1 AND target_id = $2",
        [reporter.id, reported.id],
      );
      expect(reportRows).toEqual([{ reason: "spam", status: "open", target_type: "user" }]);

      // Block the member from their profile; the profile immediately becomes 404.
      await page.getByRole("button", { name: "Block", exact: true }).click();
      await expect(page.getByText(/Blocking hides your profile from each other/)).toBeVisible();
      await page.getByRole("button", { name: `Yes, block ${reported.displayName}` }).click();
      await expect(page.getByRole("heading", { name: /this page wandered off/i })).toBeVisible();

      const reporterView = await page.goto(`/u/${reported.username}`);
      expect(reporterView?.status()).toBe(404);

      // The reported member can no longer see the reporter's profile either.
      const reportedPage = reportedSession.page;
      const reportedView = await reportedPage.goto(`/u/${reporter.username}`);
      expect(reportedView?.status()).toBe(404);

      // Discovery hides the reported member's Zone but keeps unrelated Zones.
      await gotoReady(page, "/radar");
      await page.getByRole("button", { name: "Change area" }).click();
      await searchCity(page, "Bengaluru");
      await builtInCityOption(page, "Bengaluru").click();
      await expect(page.getByRole("heading", { name: "Zones nearby", exact: true })).toBeVisible();
      await expect(nearby.getByRole("heading", { name: neutralZoneName })).toBeVisible();
      await expect(nearby.getByRole("heading", { name: reportedZoneName })).toHaveCount(0);

      // Settings lists the blocked member and can unblock them.
      await gotoReady(page, "/settings");
      await expect(page.getByRole("heading", { name: "Blocked people" })).toBeVisible();
      const blockedRow = page.locator(".safety-list li").filter({ hasText: reported.displayName });
      await expect(blockedRow).toBeVisible();
      await blockedRow.getByRole("button", { name: "Unblock" }).click();
      await expect(page.getByText("You have not blocked anyone.")).toBeVisible();

      const unblockedView = await page.goto(`/u/${reported.username}`);
      expect(unblockedView?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: reported.displayName }),
      ).toBeVisible();

      const blockRows = await db.query(
        "SELECT 1 FROM blocks WHERE blocker_id = $1 OR blocked_id = $1",
        [reporter.id],
      );
      expect(blockRows).toHaveLength(0);
    } finally {
      await reportedSession.context.close();
      await reporterSession.context.close();
    }
  });
});

import {
  acceptNextDialog,
  chooseBuiltInCity,
  expect,
  gotoReady,
  openAs,
  test,
} from "./helpers/phase2-fixtures";

const SKIP_REASON = "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.";

test.describe("Phase 2 Activities", () => {
  test("host publishes an RSVP-only venue; attendee RSVPs then cancels; host marks attendance and cancels", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(240_000);
    const host = await db.createUser("host", `Host ${db.runId}`);
    const attendee = await db.createUser("attendee", `Attendee ${db.runId}`);
    const zoneName = `Activity Circle ${db.runId}`;
    const zone = await db.createZone(host.id, {
      name: zoneName,
      slug: `activity-${db.runId}`,
      joinPolicy: "open",
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });

    const title = `Lake clean-up ${db.runId}`;
    const venueName = `Riverside community hall ${db.runId}`;
    const day = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const hostSession = await openAs(browser, host);
    const attendeeSession = await openAs(browser, attendee);
    try {
      // ---- Host creates the activity through the UI ----
      const hostPage = hostSession.page;
      await gotoReady(hostPage, `/activities/new?zone=${zone.id}`);
      await expect(hostPage.getByRole("heading", { name: "Create an activity" })).toBeVisible();
      await hostPage.selectOption("#act-zone", zone.id);
      await hostPage.fill("#act-title", title);
      await hostPage.fill(
        "#act-description",
        "We will clean the east shore together and sort recyclables at the park gate.",
      );
      await hostPage.fill("#act-capacity", "5");
      await hostPage.fill("#act-start", `${day}T10:00`);
      await hostPage.fill("#act-end", `${day}T12:00`);
      await hostPage.fill("#act-timezone", "UTC");
      await chooseBuiltInCity(hostPage, "Bengaluru");
      await expect(hostPage.locator(".city-selected-label")).toContainText("Bengaluru, India");
      await hostPage.selectOption("#act-venue-visibility", "rsvp");
      await hostPage.fill("#act-venue-name", venueName);
      await hostPage.fill(
        "#act-safety",
        "Wear closed shoes, bring drinking water and stay away from the water edge at all times.",
      );
      await hostPage.fill(
        "#act-cancel-policy",
        "Cancelled if heavy rain is forecast; updates are posted on this page.",
      );
      await hostPage.getByRole("button", { name: "Publish activity" }).click();
      await hostPage.waitForURL(/\/activities\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      const activityId = new URL(hostPage.url()).pathname.split("/").pop() ?? "";

      await expect(hostPage.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(
        hostPage.locator(".zone-tags").getByText("You organize", { exact: true }),
      ).toBeVisible();
      await expect(hostPage.getByText("Exact venue", { exact: true })).toBeVisible();
      await expect(hostPage.getByText(venueName)).toBeVisible();
      await expect(hostPage.getByRole("heading", { name: "Who's going (0)" })).toBeVisible();
      await expect(hostPage.getByText("Nobody has said yes yet.")).toBeVisible();
      await expect(
        hostPage.getByText(
          "Meet in a public place, tell someone where you are going and leave if you feel unsafe.",
        ),
      ).toBeVisible();

      // ---- Attendee cannot see the exact venue until they RSVP ----
      const attendeePage = attendeeSession.page;
      await gotoReady(attendeePage, `/activities/${activityId}`);
      await expect(attendeePage.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(attendeePage.getByText("Exact venue unlocks after you RSVP.")).toBeVisible();
      await expect(attendeePage.getByText(venueName)).toHaveCount(0);
      await expect(attendeePage.getByText("Exact venue", { exact: true })).toHaveCount(0);

      await attendeePage.getByRole("button", { name: /RSVP .* going/i }).click();
      await expect(
        attendeePage.getByText(
          "You are going. The exact venue or join link may now be visible below.",
        ),
      ).toBeVisible();
      await expect(attendeePage.getByText("Exact venue", { exact: true })).toBeVisible();
      await expect(attendeePage.getByText(venueName)).toBeVisible();
      await expect(
        attendeePage.locator(".zone-tags").getByText("Going", { exact: true }),
      ).toBeVisible();
      await expect(attendeePage.getByText("Who is going (1)")).toBeVisible();
      await expect(attendeePage.getByRole("button", { name: "Cancel my RSVP" })).toBeVisible();

      // ---- Host marks manual attendance ----
      await hostPage.reload();
      const attendanceRow = hostPage
        .locator(".attendance-row")
        .filter({ hasText: attendee.displayName });
      await expect(attendanceRow).toBeVisible();
      await attendanceRow.getByRole("button", { name: "Mark attended" }).click();
      await expect(
        attendanceRow.getByRole("button", { name: "Attended", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      const attendance = await db.query<{ attended: boolean }>(
        "SELECT attended FROM activity_attendance WHERE activity_id = $1 AND user_id = $2",
        [activityId, attendee.id],
      );
      expect(attendance).toEqual([{ attended: true }]);

      // ---- Attendee cancels their RSVP and the venue hides again ----
      acceptNextDialog(attendeePage);
      await attendeePage.getByRole("button", { name: "Cancel my RSVP" }).click();
      await expect(attendeePage.getByText("Your RSVP was cancelled.")).toBeVisible();
      await expect(attendeePage.getByRole("button", { name: /RSVP .* going/i })).toBeVisible();
      await expect(attendeePage.getByText("Exact venue unlocks after you RSVP.")).toBeVisible();
      await expect(attendeePage.getByText(venueName)).toHaveCount(0);

      // ---- The published activity is discoverable from a manual city on the Radar ----
      const radarPage = await attendeeSession.context.newPage();
      try {
        await gotoReady(radarPage, "/radar");
        await radarPage.getByRole("button", { name: "Change area" }).click();
        await chooseBuiltInCity(radarPage, "Bengaluru");
        const activitiesNearby = radarPage.locator("section").filter({
          has: radarPage.getByRole("heading", { name: "Activities nearby", exact: true }),
        });
        await expect(activitiesNearby).toBeVisible();
        await expect(activitiesNearby.getByRole("link", { name: title })).toBeVisible();
        await expect(activitiesNearby.getByText("Under 2 km").first()).toBeVisible();
      } finally {
        await radarPage.close();
      }

      // ---- Host cancels the activity with a reason ----
      await hostPage.getByRole("button", { name: "Cancel activity" }).click();
      await hostPage.fill("#cancel-reason", "Heavy rain forecast; we will reschedule soon.");
      await hostPage.getByRole("button", { name: "Confirm cancellation" }).click();
      await expect(
        hostPage.getByRole("heading", { name: "This activity was cancelled" }),
      ).toBeVisible();
      await expect(
        hostPage.getByText("Reason: Heavy rain forecast; we will reschedule soon."),
      ).toBeVisible();

      await attendeePage.reload();
      await expect(
        attendeePage.getByRole("heading", { name: "This activity was cancelled" }),
      ).toBeVisible();
      await expect(
        attendeePage.getByText("Reason: Heavy rain forecast; we will reschedule soon."),
      ).toBeVisible();
      await expect(attendeePage.getByRole("button", { name: /RSVP .* going/i })).toHaveCount(0);

      const stored = await db.query<{
        status: string;
        cancel_reason: string | null;
        exact_venue_name: string;
      }>(
        "SELECT a.status, a.cancel_reason, l.exact_venue_name FROM activities a JOIN activity_locations l ON l.activity_id = a.id WHERE a.id = $1",
        [activityId],
      );
      expect(stored).toEqual([
        {
          status: "cancelled",
          cancel_reason: "Heavy rain forecast; we will reschedule soon.",
          exact_venue_name: venueName,
        },
      ]);
    } finally {
      await attendeeSession.context.close();
      await hostSession.context.close();
    }
  });
});

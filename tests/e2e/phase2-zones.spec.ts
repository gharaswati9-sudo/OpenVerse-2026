import {
  builtInCityOption,
  chooseBuiltInCity,
  escapeRegExp,
  expect,
  gotoReady,
  openAs,
  searchCity,
  test,
} from "./helpers/phase2-fixtures";

const SKIP_REASON = "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.";

test.describe("Phase 2 Zones and Radar", () => {
  test("owner creates a Zone and discovers it from a manual city on the Radar", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(180_000);
    const owner = await db.createUser("owner", `Owner ${db.runId}`);
    const { context, page } = await openAs(browser, owner);
    try {
      const zoneName = `Lake Circle ${db.runId}`;

      await gotoReady(page, "/zones/new");
      await expect(page.getByRole("heading", { name: "Create a Zone" })).toBeVisible();
      await page.fill("#zone-name", zoneName);
      await page.fill("#zone-purpose", "Keep the lake clean and neighbours connected.");
      await page.selectOption("#zone-category", "Environment");
      await page.fill(
        "#zone-description",
        "A welcoming Zone where neighbours plan lake clean-ups, safety walks and shared weekend activities together.",
      );
      await page.selectOption("#zone-visibility", "public");
      await page.selectOption("#zone-join-policy", "request");
      await chooseBuiltInCity(page, "Bengaluru");
      await expect(page.locator(".city-selected-label")).toContainText("Bengaluru, India");
      await page.fill(
        "#zone-safety",
        "Meet in public places, tell a friend where you are going and report anything unsafe.",
      );
      await page.getByRole("button", { name: "Create Zone" }).click();
      await page.waitForURL(new RegExp(`/zones/lake-circle-${db.runId}$`), { timeout: 45_000 });

      const slug = new URL(page.url()).pathname.split("/").pop() ?? "";
      expect(slug.length).toBeGreaterThan(2);
      await expect(page.getByRole("heading", { level: 1, name: zoneName })).toBeVisible();
      await expect(page.locator(".zone-tags").getByText("Public", { exact: true })).toBeVisible();
      await expect(
        page.locator(".zone-tags").getByText("Request to join", { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".zone-tags").getByText("Owner", { exact: true })).toBeVisible();
      await expect(
        page.locator(".zone-tags").getByText("Environment", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Manage Zone" })).toBeVisible();
      await expect(page.getByText("Zone owner", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Safety guidance" })).toBeVisible();
      await expect(page.getByText("Be respectful", { exact: true })).toBeVisible();

      // The new Zone is listed in the Zones directory.
      await page.goto("/zones");
      await expect(
        page.getByRole("heading", { level: 1, name: "Zones", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: new RegExp(escapeRegExp(zoneName)) }).first(),
      ).toBeVisible();

      // Discover it from a manually picked city on the Radar (equal map + list view).
      await gotoReady(page, "/radar");
      await expect(page.getByRole("heading", { level: 1, name: "Zone Radar" })).toBeVisible();
      await page.getByRole("button", { name: "Change area" }).click();
      await chooseBuiltInCity(page, "Bengaluru");
      await expect(page.getByText("Previewing an area (not saved)")).toBeVisible();

      const nearby = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Zones nearby", exact: true }) });
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();
      await expect(nearby.getByText("Under 2 km").first()).toBeVisible();
      await expect(page.locator(".radar-map-wrap .leaflet-container")).toBeVisible();
      await expect(page.locator(".radar-map-wrap .radar-marker").first()).toBeVisible();

      await page.getByRole("button", { name: "List", exact: true }).click();
      await expect(page.locator(".radar-layout-mode-list")).toBeVisible();
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();
      await page.getByRole("button", { name: "Map", exact: true }).click();
      await expect(page.locator(".radar-layout-mode-map")).toBeVisible();
      await expect(page.locator(".radar-map-wrap .leaflet-container")).toBeVisible();
      await page.getByRole("button", { name: "Map + list" }).click();
      await expect(page.locator(".radar-layout-mode-split")).toBeVisible();

      // Setting the previewed city as the saved location persists it.
      await page.getByRole("button", { name: /Set .*Bengaluru, India.* as my location/ }).click();
      await expect(page.getByText("Location set to Bengaluru, India.")).toBeVisible();
      await expect(page.getByText("Discovering near Bengaluru, India")).toBeVisible();
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();

      await page.reload();
      await expect(page.getByText("Discovering near Bengaluru, India")).toBeVisible();
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();

      // Only coarse coordinates (2 decimals) were stored.
      const stored = await db.query<{
        lat: string;
        lng: string;
        source: string;
        city_label: string;
      }>(
        "SELECT lat_coarse::text AS lat, lng_coarse::text AS lng, source, city_label FROM user_location_preferences WHERE user_id = $1",
        [owner.id],
      );
      expect(stored).toEqual([
        { lat: "12.97", lng: "77.59", source: "manual", city_label: "Bengaluru, India" },
      ]);
    } finally {
      await context.close();
    }
  });

  test("one-shot geolocation stores only rounded coordinates and finds nearby Zones", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(180_000);
    const owner = await db.createUser("geo", `Geo ${db.runId}`);
    const zoneName = `Geo Garden ${db.runId}`;
    await db.createZone(owner.id, {
      name: zoneName,
      slug: `geo-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    const { context, page } = await openAs(browser, owner, {
      geolocation: { latitude: 12.973412, longitude: 77.594287 },
    });
    try {
      await gotoReady(page, "/radar");
      await page.getByRole("button", { name: "Use my location once" }).click();
      await expect(
        page.getByText("Using your broad area once. We stored only rounded coordinates."),
      ).toBeVisible();
      await expect(page.getByText(/Discovering near Bengaluru/)).toBeVisible();
      const nearby = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Zones nearby", exact: true }) });
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();

      const stored = await db.query<{
        lat: string;
        lng: string;
        source: string;
        geohash: string | null;
        area_label: string;
      }>(
        "SELECT lat_coarse::text AS lat, lng_coarse::text AS lng, source, geohash, area_label FROM user_location_preferences WHERE user_id = $1",
        [owner.id],
      );
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        lat: "12.97",
        lng: "77.59",
        source: "device",
        area_label: "Bengaluru",
      });
      expect(stored[0].geohash?.length ?? 0).toBeLessThanOrEqual(4);
    } finally {
      await context.close();
    }
  });

  test("denied geolocation falls back to manual city search without permission", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(180_000);
    const owner = await db.createUser("denied", `Denied ${db.runId}`);
    const zoneName = `Manual Map ${db.runId}`;
    await db.createZone(owner.id, {
      name: zoneName,
      slug: `manual-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    // No geolocation permission is granted to this context, so the browser denies it.
    const { context, page } = await openAs(browser, owner);
    try {
      await gotoReady(page, "/radar");
      await page.getByRole("button", { name: "Use my location once" }).click();
      await expect(page.locator("p.field-error[role='alert']")).toContainText(
        "Location permission was denied or unavailable",
      );
      const cityInput = page.getByPlaceholder("Search city or area, e.g. Bengaluru");
      await expect(cityInput).toBeVisible();
      await searchCity(page, "Bengaluru");
      await builtInCityOption(page, "Bengaluru").click();
      const nearby = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Zones nearby", exact: true }) });
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("owner requests, approves and appoints a moderator with role-based access", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(240_000);
    const owner = await db.createUser("owner", `Owner ${db.runId}`);
    const applicant = await db.createUser("applicant", `Applicant ${db.runId}`);
    const zoneName = `Join Circle ${db.runId}`;
    const slug = `join-${db.runId}`;
    await db.createZone(owner.id, {
      name: zoneName,
      slug,
      joinPolicy: "request",
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });

    const ownerSession = await openAs(browser, owner);
    const applicantSession = await openAs(browser, applicant);
    try {
      const applicantPage = applicantSession.page;
      await gotoReady(applicantPage, `/zones/${slug}`);
      await expect(applicantPage.getByRole("heading", { level: 1, name: zoneName })).toBeVisible();
      await applicantPage.getByRole("button", { name: "Request to join" }).click();
      await applicantPage.fill("#join-message", "I live nearby and want to help with clean-ups.");
      await applicantPage.getByRole("button", { name: "Send request" }).click();
      await expect(
        applicantPage.getByText("Request sent. A moderator will review it."),
      ).toBeVisible();
      await expect(
        applicantPage.getByText(/Your request is waiting for a moderator/),
      ).toBeVisible();
      await expect(
        applicantPage.getByRole("button", { name: "Cancel join request" }),
      ).toBeVisible();

      const ownerPage = ownerSession.page;
      await gotoReady(ownerPage, `/zones/${slug}/manage`);
      const requestsCard = ownerPage
        .locator(".card")
        .filter({ has: ownerPage.getByRole("heading", { name: "Join requests" }) });
      await expect(requestsCard.getByRole("link", { name: applicant.displayName })).toBeVisible();
      await expect(
        requestsCard.getByText(/I live nearby and want to help with clean-ups\./),
      ).toBeVisible();
      await requestsCard.getByRole("button", { name: "Approve" }).click();
      await expect(
        ownerPage.getByText("Request approved. The person is now a member."),
      ).toBeVisible();
      await expect(requestsCard.getByText("No pending join requests.")).toBeVisible();

      const membersCard = ownerPage
        .locator(".card")
        .filter({ has: ownerPage.getByRole("heading", { name: "Members" }) });
      await expect(membersCard.getByRole("link", { name: applicant.displayName })).toBeVisible();
      await ownerPage.selectOption(`#role-${applicant.id}`, "moderator");
      await membersCard.getByRole("button", { name: "Save role" }).click();
      await expect(ownerPage.getByText("Member role updated.")).toBeVisible();
      await ownerPage.reload();
      await expect(ownerPage.locator(`#role-${applicant.id}`)).toHaveValue("moderator");

      // The appointed moderator gets moderation tools but not owner-only controls.
      await applicantPage.reload();
      await expect(
        applicantPage.locator(".zone-tags").getByText("Moderator", { exact: true }),
      ).toBeVisible();
      await applicantPage.getByRole("link", { name: "Manage Zone" }).click();
      await applicantPage.waitForURL(`**/zones/${slug}/manage`, { timeout: 30_000 });
      await expect(applicantPage.getByRole("heading", { name: "Join requests" })).toBeVisible();
      await expect(applicantPage.getByRole("heading", { name: "Invites" })).toBeVisible();
      await expect(applicantPage.getByRole("heading", { name: "Edit Zone details" })).toHaveCount(
        0,
      );
      await expect(applicantPage.getByRole("heading", { name: "Transfer ownership" })).toHaveCount(
        0,
      );
      await expect(applicantPage.getByRole("heading", { name: "Archive or delete" })).toHaveCount(
        0,
      );
      await expect(applicantPage.getByRole("heading", { name: "Member permissions" })).toHaveCount(
        0,
      );

      // A moderator can create an invite link, and the last owner still cannot leave.
      const invitesCard = applicantPage
        .locator(".card")
        .filter({ has: applicantPage.getByRole("heading", { name: "Invites" }) });
      await invitesCard.getByRole("button", { name: "Create invite link" }).click();
      await expect(applicantPage.getByText("New invite link (Member)")).toBeVisible();
      await gotoReady(applicantPage, `/zones/${slug}`);
      await expect(applicantPage.getByRole("button", { name: "Leave" })).toBeVisible();
      await ownerPage.goto(`/zones/${slug}`);
      await expect(ownerPage.getByRole("button", { name: "Leave" })).toHaveCount(0);
    } finally {
      await applicantSession.context.close();
      await ownerSession.context.close();
    }
  });

  test("private Zone is 404 to outsiders and joins through a single-use invite link", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(240_000);
    const owner = await db.createUser("owner", `Owner ${db.runId}`);
    const invitee = await db.createUser("invitee", `Invitee ${db.runId}`);
    const outsider = await db.createUser("outsider", `Outsider ${db.runId}`);
    const zoneName = `Private Grove ${db.runId}`;
    const slug = `private-${db.runId}`;
    const zone = await db.createZone(owner.id, {
      name: zoneName,
      slug,
      visibility: "private",
      joinPolicy: "invite_only",
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    const activity = await db.createActivity(zone.id, owner.id, {
      title: `Members walk ${db.runId}`,
      exactVenueName: `Secret hall ${db.runId}`,
    });

    const ownerSession = await openAs(browser, owner);
    const inviteeSession = await openAs(browser, invitee);
    const outsiderSession = await openAs(browser, outsider);
    try {
      const outsiderPage = outsiderSession.page;
      const zoneResponse = await outsiderPage.goto(`/zones/${slug}`);
      expect(zoneResponse?.status()).toBe(404);
      await expect(
        outsiderPage.getByRole("heading", { name: /this page wandered off/i }),
      ).toBeVisible();

      const activityResponse = await outsiderPage.goto(`/activities/${activity.id}`);
      expect(activityResponse?.status()).toBe(404);

      // The management page is also a real 404 (not just hidden client-side).
      const manageResponse = await outsiderPage.goto(`/zones/${slug}/manage`);
      expect(manageResponse?.status()).toBe(404);

      // Unknown or malformed activity ids return 404 without leaking details.
      const missingActivityResponse = await outsiderPage.goto(
        `/activities/00000000-0000-4000-8000-000000000000`,
      );
      expect(missingActivityResponse?.status()).toBe(404);

      // Private Zones never appear in discovery for non-members.
      await gotoReady(outsiderPage, "/radar");
      await outsiderPage.getByRole("button", { name: "Change area" }).click();
      await chooseBuiltInCity(outsiderPage, "Bengaluru");
      await expect(
        outsiderPage.getByRole("heading", { name: "Zones nearby", exact: true }),
      ).toBeVisible();
      await expect(outsiderPage.getByRole("heading", { name: zoneName })).toHaveCount(0);

      const ownerPage = ownerSession.page;
      await gotoReady(ownerPage, `/zones/${slug}/manage`);
      await ownerPage.getByRole("button", { name: "Create invite link" }).click();
      await expect(ownerPage.getByText("New invite link (Member)")).toBeVisible();
      const inviteUrl = (await ownerPage.locator(".invite-url").textContent())?.trim() ?? "";
      expect(inviteUrl).toContain("/zones/invite/");
      const token = inviteUrl.split("/zones/invite/")[1] ?? "";
      expect(token.length).toBeGreaterThanOrEqual(20);

      const inviteePage = inviteeSession.page;
      await gotoReady(inviteePage, `/zones/invite/${token}`);
      await expect(inviteePage.getByText("This invite is ready to use.")).toBeVisible();
      await expect(inviteePage.getByRole("heading", { level: 2, name: zoneName })).toBeVisible();
      await expect(inviteePage.getByText("Role: Member")).toBeVisible();
      await inviteePage.getByRole("button", { name: "Accept invite" }).click();
      await inviteePage.waitForURL(new RegExp(`/zones/${slug}$`), { timeout: 30_000 });
      await expect(inviteePage.getByRole("heading", { level: 1, name: zoneName })).toBeVisible();
      await expect(
        inviteePage.locator(".zone-tags").getByText("Member", { exact: true }),
      ).toBeVisible();

      // Members can open the private Zone's activity; the RSVP-only venue stays hidden.
      const memberActivity = await inviteePage.goto(`/activities/${activity.id}`);
      expect(memberActivity?.status()).toBe(200);
      await expect(
        inviteePage.getByRole("heading", { level: 1, name: activity.title }),
      ).toBeVisible();
      await expect(inviteePage.getByText(activity.exactVenueName)).toHaveCount(0);
      await expect(inviteePage.getByText("Exact venue unlocks after you RSVP.")).toBeVisible();

      // The invite link is single-use.
      await outsiderPage.goto(`/zones/invite/${token}`);
      await expect(outsiderPage.getByText("This invite has already been used.")).toBeVisible();
      await expect(outsiderPage.getByRole("button", { name: "Accept invite" })).toHaveCount(0);

      // Single-use verified at the API too: accepting again is refused.
      const replay = await outsiderPage.request.post(`/api/v1/invites/${token}`, {
        data: { action: "accept" },
        headers: { Origin: new URL(outsiderPage.url()).origin },
      });
      expect(replay.status()).toBe(409);
    } finally {
      await outsiderSession.context.close();
      await inviteeSession.context.close();
      await ownerSession.context.close();
    }
  });
});

test.describe("Phase 2 Radar mobile and keyboard", () => {
  test("Radar city search works at 360px using only the keyboard", async ({ browser, db }) => {
    test.skip(!db.available, SKIP_REASON);
    test.setTimeout(180_000);
    const owner = await db.createUser("mobile", `Mobile ${db.runId}`);
    const zoneName = `Tiny Screen ${db.runId}`;
    await db.createZone(owner.id, {
      name: zoneName,
      slug: `mobile-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    const { context, page } = await openAs(browser, owner);
    try {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoReady(page, "/radar");

      // Keyboard opens the location panel.
      const changeArea = page.getByRole("button", { name: "Change area" });
      await changeArea.focus();
      await page.keyboard.press("Enter");
      const cityInput = page.getByPlaceholder("Search city or area, e.g. Bengaluru");
      await expect(cityInput).toBeVisible();

      // Type, search with Enter, and pick the built-in result with Enter.
      await cityInput.focus();
      await page.keyboard.type("Bengaluru");
      await page.keyboard.press("Enter");
      const option = builtInCityOption(page, "Bengaluru");
      await expect(option).toBeVisible();
      await option.focus();
      await page.keyboard.press("Enter");

      const nearby = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Zones nearby", exact: true }) });
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();

      // No horizontal overflow of the main Radar content at 360px.
      const layout = await page.evaluate(() => {
        const read = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right };
        };
        return {
          viewport: window.innerWidth,
          shell: read(".radar-shell"),
          list: read(".radar-list"),
        };
      });
      expect(layout.viewport).toBe(360);
      expect(layout.shell).not.toBeNull();
      expect(layout.list).not.toBeNull();
      expect(layout.shell!.left).toBeGreaterThanOrEqual(0);
      expect(layout.shell!.right).toBeLessThanOrEqual(360);
      expect(layout.list!.right).toBeLessThanOrEqual(360);

      // The equal list view still shows the result on a small screen.
      await page.getByRole("button", { name: "List", exact: true }).click();
      await expect(page.locator(".radar-layout-mode-list")).toBeVisible();
      await expect(nearby.getByRole("heading", { name: zoneName })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});

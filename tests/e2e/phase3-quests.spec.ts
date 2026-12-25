import { acceptNextDialog, expect, gotoReady, openAs, test } from "./helpers/phase2-fixtures";

function futureDateTimeInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T10:00`;
}

test.describe("Phase 3 quest loop", () => {
  test("problem to quest to team to submission to review to vote to result and XP", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    test.setTimeout(420_000);

    const owner = await db.createUser("qowner", `Quest Owner ${db.runId}`);
    const member = await db.createUser("qmember", `Quest Member ${db.runId}`);
    const second = await db.createUser("qsecond", `Quest Second ${db.runId}`);
    const zoneName = `Quest Zone ${db.runId}`;
    const zone = await db.createZone(owner.id, {
      name: zoneName,
      slug: `quest-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    await db.query("INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1,$2,'member')", [
      zone.id,
      member.id,
    ]);
    await db.query("INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1,$2,'member')", [
      zone.id,
      second.id,
    ]);

    const problemTitle = `Litter at the east gate ${db.runId}`;
    const questTitle = `East gate clean-up ${db.runId}`;

    const memberSession = await openAs(browser, member);
    const secondSession = await openAs(browser, second);
    const ownerSession = await openAs(browser, owner);

    try {
      // 1. Member posts a problem, supports it and comments.
      const memberPage = memberSession.page;
      await gotoReady(memberPage, "/quests");
      const problemForm = memberPage.getByRole("form", { name: "Post a problem" });
      await problemForm.locator('select[name="zoneId"]').selectOption(zone.id);
      await problemForm.getByLabel("Title").fill(problemTitle);
      await problemForm.getByLabel("Category").fill("Environment");
      await problemForm
        .getByLabel("Context")
        .fill("The east gate path is covered in plastic bottles every weekend after the market.");
      await problemForm
        .getByLabel("Desired outcome")
        .fill("A clean path and a repeatable weekend clean-up routine.");
      await problemForm
        .getByLabel("Safety considerations (optional)")
        .fill("Use gloves and stay on the public path.");
      await problemForm.getByRole("button", { name: "Post problem" }).click();
      await expect(memberPage.getByRole("heading", { name: problemTitle })).toBeVisible();

      const problemCard = memberPage
        .locator("article.problem-card")
        .filter({ hasText: problemTitle });
      await problemCard
        .getByRole("textbox", { name: "Add a comment" })
        .fill("I can bring gloves and litter pickers.");
      await problemCard.getByRole("button", { name: "Post comment" }).click();
      await expect(problemCard.getByText("I can bring gloves and litter pickers.")).toBeVisible();
      await problemCard.getByRole("button", { name: "Support", exact: true }).click();
      await expect(problemCard.getByText("1 supports")).toBeVisible();

      // 2. Owner triages the problem and converts it into a linked quest draft.
      const ownerPage = ownerSession.page;
      await gotoReady(ownerPage, "/quests");
      const ownerProblemCard = ownerPage
        .locator("article.problem-card")
        .filter({ hasText: problemTitle });
      await expect(ownerProblemCard).toBeVisible();
      await ownerProblemCard
        .getByRole("combobox", { name: "Problem status" })
        .selectOption("accepted");
      await ownerProblemCard
        .getByRole("textbox", { name: "Status reason" })
        .fill("Clear, safe and achievable in one weekend.");
      await ownerProblemCard.getByRole("button", { name: "Update status" }).click();
      await expect(ownerProblemCard.locator(".quest-status")).toHaveText("Accepted");

      await ownerPage.getByRole("tab", { name: /Quests/ }).click();
      const questForm = ownerPage.getByRole("form", { name: "Create quest" });
      await questForm.locator('select[name="zoneId"]').selectOption({ label: zoneName });
      await questForm
        .locator('select[name="problemId"]')
        .selectOption({ label: `[${zoneName}] ${problemTitle}` });
      await questForm.locator('input[name="title"]').fill(questTitle);
      await questForm.locator('input[name="category"]').fill("Environment");
      await questForm
        .locator('textarea[name="goal"]')
        .fill("Organise a safe lake shore clean-up with a clear evidence trail.");
      await questForm
        .locator('textarea[name="brief"]')
        .fill(
          "Plan, run and document a community clean-up along the east shore with safety notes.",
        );
      await questForm
        .locator('textarea[name="rules"]')
        .fill(
          "Work in pairs, wear gloves, stay away from the water edge and never enter private property.",
        );
      await questForm
        .locator('textarea[name="deliverables"]')
        .fill("A short report with waste collected, photos and safety actions taken.");
      await questForm
        .locator('textarea[name="evidenceCriteria"]')
        .fill("At least one photo link, a short summary and declared individual contribution.");
      await questForm
        .locator('textarea[name="safetyGuidance"]')
        .fill("Meet at the public park gate, use gloves and stop if conditions become unsafe.");
      await questForm.locator('input[name="submissionDeadline"]').fill(futureDateTimeInput(7));
      await questForm.locator('input[name="votingDeadline"]').fill(futureDateTimeInput(10));
      await questForm.getByRole("button", { name: "Create quest draft" }).click();
      await expect(ownerPage.getByRole("link", { name: questTitle })).toBeVisible();

      const questRows = await db.query<{ id: string }>(
        "SELECT id FROM quest_instances WHERE title = $1",
        [questTitle],
      );
      const questId = questRows[0].id;
      const linkRows = await db.query<{ problem_id: string }>(
        "SELECT problem_id FROM problem_quest_links WHERE quest_instance_id = $1",
        [questId],
      );
      expect(linkRows).toHaveLength(1);

      // 3. Owner opens the quest, member and second join and form a team.
      await ownerPage.getByRole("link", { name: questTitle }).click();
      await ownerPage.waitForLoadState("networkidle");
      await expect(ownerPage.getByRole("heading", { level: 1, name: questTitle })).toBeVisible();
      await ownerPage.getByRole("button", { name: "Publish quest" }).click();
      await expect(ownerPage.locator('[aria-label="Quest details"] .quest-status')).toHaveText(
        "Published",
      );
      await ownerPage.getByRole("button", { name: "Open quest" }).click();
      await expect(ownerPage.locator('[aria-label="Quest details"] .quest-status')).toHaveText(
        "Open",
      );

      await gotoReady(memberPage, `/quests/${questId}`);
      await memberPage.getByRole("button", { name: "Join quest" }).click();
      await expect(memberPage.getByText("You joined this quest")).toBeVisible();
      const teamForm = memberPage.getByRole("form", { name: "Create team" });
      await teamForm.getByLabel("Team name").fill("Shore Team");
      await teamForm.getByLabel("Purpose (optional)").fill("Clean the east gate path together.");
      await teamForm.getByLabel("Capacity (optional)").fill("2");
      await teamForm.getByRole("button", { name: "Create team" }).click();
      await expect(memberPage.getByRole("heading", { name: "Shore Team" })).toBeVisible();

      await gotoReady(secondSession.page, `/quests/${questId}`);
      await secondSession.page.getByRole("button", { name: "Join quest" }).click();
      await expect(secondSession.page.getByText("You joined this quest")).toBeVisible();
      const teamCard = secondSession.page
        .locator("article.quest-card")
        .filter({ hasText: "Shore Team" });
      await teamCard.getByRole("button", { name: "Join team" }).click();
      await expect(teamCard.getByText(`Quest Second ${db.runId}`)).toBeVisible();

      // 4. Both members submit evidence.
      const submitForm = memberPage.getByRole("form", { name: "Submit evidence" });
      await submitForm.getByLabel("Evidence title").fill("First clean-up report");
      await submitForm
        .getByLabel("Summary")
        .fill("We collected four bags of litter along the east gate path.");
      await submitForm
        .getByLabel("Project link (https)")
        .fill("https://example.org/reports/east-gate");
      await submitForm
        .getByLabel("Evidence links, one per line")
        .fill("https://example.org/photos/before-after");
      await submitForm
        .getByLabel("My declared contribution")
        .fill("Led the team, collected litter and wrote the report.");
      await submitForm.getByRole("button", { name: "Submit evidence" }).click();
      await expect(
        memberPage.getByRole("heading", { name: "First clean-up report" }),
      ).toBeVisible();

      const secondSubmitForm = secondSession.page.getByRole("form", { name: "Submit evidence" });
      await secondSubmitForm.getByLabel("Evidence title").fill("Second evidence report");
      await secondSubmitForm
        .getByLabel("Summary")
        .fill("Documented the safety briefing and the waste estimate.");
      await secondSubmitForm
        .getByLabel("Evidence links, one per line")
        .fill("https://example.org/photos/checklist");
      await secondSubmitForm
        .getByLabel("My declared contribution")
        .fill("Ran the safety briefing and took photos.");
      await secondSubmitForm.getByRole("button", { name: "Submit evidence" }).click();
      await expect(
        secondSession.page.getByRole("heading", { name: "Second evidence report" }),
      ).toBeVisible();

      // 5. Owner approves both submissions.
      await ownerPage.reload();
      await ownerPage.waitForLoadState("networkidle");
      for (const submissionTitle of ["First clean-up report", "Second evidence report"]) {
        const card = ownerPage.locator("article.quest-card").filter({ hasText: submissionTitle });
        const reviewForm = card.getByRole("form", { name: "Review submission" });
        await reviewForm.getByLabel("Decision").selectOption("approved");
        await reviewForm.getByLabel("Reason").fill("Clear evidence and safe contribution.");
        await reviewForm.getByRole("button", { name: "Submit review" }).click();
        await expect(card.locator(".quest-status")).toHaveText("approved");
      }

      // 6. Owner moves the quest through review into voting.
      await ownerPage.getByRole("button", { name: "Close submissions" }).click();
      await expect(ownerPage.locator('[aria-label="Quest details"] .quest-status')).toHaveText(
        "Submissions closed",
      );
      await ownerPage.getByRole("button", { name: "Start review" }).click();
      await expect(ownerPage.locator('[aria-label="Quest details"] .quest-status')).toHaveText(
        "In review",
      );
      await ownerPage.getByRole("button", { name: "Start voting" }).click();
      await expect(ownerPage.locator('[aria-label="Quest details"] .quest-status')).toHaveText(
        "Voting open",
      );

      // 7. Eligible members vote; self-vote is not offered.
      await memberPage.reload();
      await memberPage.waitForLoadState("networkidle");
      const ownCard = memberPage
        .locator("article.quest-card")
        .filter({ hasText: "First clean-up report" });
      await expect(ownCard.getByRole("button", { name: "Vote for this submission" })).toHaveCount(
        0,
      );
      const otherCard = memberPage
        .locator("article.quest-card")
        .filter({ hasText: "Second evidence report" });
      await otherCard.getByRole("button", { name: "Vote for this submission" }).click();
      await expect(otherCard.getByText("Your vote")).toBeVisible();

      await secondSession.page.reload();
      await secondSession.page.waitForLoadState("networkidle");
      const voteTarget = secondSession.page
        .locator("article.quest-card")
        .filter({ hasText: "First clean-up report" });
      await voteTarget.getByRole("button", { name: "Vote for this submission" }).click();
      await expect(voteTarget.getByText("Your vote")).toBeVisible();

      // 8. Close the voting window (time travel in the test database), then finalize twice safely.
      await db.query(
        "UPDATE quest_instances SET submission_deadline = now() - interval '2 minutes', voting_deadline = now() - interval '1 minute' WHERE id = $1",
        [questId],
      );
      await ownerPage.reload();
      await ownerPage.waitForLoadState("networkidle");
      await expect(ownerPage.getByRole("button", { name: "Finalize quest" })).toBeVisible();
      acceptNextDialog(ownerPage);
      await ownerPage.getByRole("button", { name: "Finalize quest" }).click();
      const results = ownerPage.locator('section[aria-label="Results"]');
      await expect(results).toBeVisible();
      await expect(results).toContainText("Ranking uses approved submissions");
      await expect(results).toContainText("#1 First clean-up report");

      const counts = await db.query<{
        results: number;
        xp: number;
        badges: number;
        portfolio: number;
      }>(
        `SELECT
           (SELECT COUNT(*)::int FROM quest_results WHERE quest_instance_id = $1) AS results,
           (SELECT COUNT(*)::int FROM xp_transactions WHERE source_id = $1) AS xp,
           (SELECT COUNT(*)::int FROM badge_awards WHERE source_id = $1) AS badges,
           (SELECT COUNT(*)::int FROM portfolio_items WHERE quest_instance_id = $1) AS portfolio`,
        [questId],
      );
      expect(counts[0]).toEqual({ results: 1, xp: 2, badges: 2, portfolio: 2 });

      // 8b. Platform admin adjusts the finalized result with a visible reason; the change is audited.
      await db.query("UPDATE users SET platform_role = 'admin' WHERE id = $1", [owner.id]);
      await ownerPage.reload();
      await ownerPage.waitForLoadState("networkidle");
      const adjustForm = ownerPage.getByRole("form", { name: "Adjust result" });
      await adjustForm.getByLabel("Adjustment reason").fill("Tie-break reviewed manually by admin");
      await adjustForm.getByRole("button", { name: "Save adjustment" }).click();
      await expect(
        ownerPage.getByRole("status").filter({ hasText: "Result adjustment saved and audited." }),
      ).toBeVisible();
      const resultsSection = ownerPage.locator('section[aria-label="Results"]');
      await expect(resultsSection).toContainText("Adjustment history");
      await expect(resultsSection).toContainText("Tie-break reviewed manually by admin");
      const adjustmentRows = await db.query<{ reason: string }>(
        "SELECT reason FROM result_adjustments WHERE actor_id = $1",
        [owner.id],
      );
      expect(adjustmentRows.map((row) => row.reason)).toContain(
        "Tie-break reviewed manually by admin",
      );

      // 9. Member sees result explanation, XP source, badge and portfolio; profile shows growth.
      await memberPage.reload();
      await memberPage.waitForLoadState("networkidle");
      const memberResults = memberPage.locator('section[aria-label="Results"]');
      await expect(memberResults).toBeVisible();
      await expect(memberResults).toContainText(
        "+100 XP — Approved quest completion (source: quest_completion)",
      );
      await expect(memberResults).toContainText("Quest finisher");
      await expect(memberResults).toContainText("Your portfolio entries");

      await gotoReady(memberPage, "/profile");
      await expect(memberPage.getByText("100 XP total")).toBeVisible();
      await expect(memberPage.getByText("Approved quest completion").first()).toBeVisible();
    } finally {
      await memberSession.context.close();
      await secondSession.context.close();
      await ownerSession.context.close();
    }
  });

  test("keyboard-only member posts and supports a problem", async ({ browser, db }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    test.setTimeout(180_000);
    const owner = await db.createUser("qkbd", `Quest Keyboard ${db.runId}`);
    const zoneName = `Keyboard Zone ${db.runId}`;
    await db.createZone(owner.id, {
      name: zoneName,
      slug: `kbd-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    const problemTitle = `Missing bus stop sign ${db.runId}`;
    const session = await openAs(browser, owner);
    try {
      const page = session.page;
      await gotoReady(page, "/quests");
      const problemForm = page.getByRole("form", { name: "Post a problem" });
      await problemForm.getByLabel("Title").focus();
      await page.keyboard.type(problemTitle);
      await page.keyboard.press("Tab");
      await page.keyboard.type("Environment");
      await page.keyboard.press("Tab"); // skip optional area label
      await page.keyboard.press("Tab"); // context
      await page.keyboard.type(
        "The bus stop sign is missing and riders cannot find the stop after dark.",
      );
      await page.keyboard.press("Tab");
      await page.keyboard.type("A visible bus stop sign installed with the city transport office.");
      await page.keyboard.press("Tab");
      await page.keyboard.type("Use gloves and work in daylight with a partner.");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");

      await expect(page.getByRole("heading", { name: problemTitle })).toBeVisible();
      const card = page.locator("article.problem-card").filter({ hasText: problemTitle });
      const supportButton = card.getByRole("button", { name: "Support", exact: true });
      await supportButton.focus();
      await page.keyboard.press("Enter");
      await expect(card.getByText("1 supports")).toBeVisible();
    } finally {
      await session.context.close();
    }
  });

  test("shows quest deadlines in the viewer's own timezone", async ({ browser, db }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    test.setTimeout(180_000);
    const owner = await db.createUser("qtz", `Quest Timezone ${db.runId}`);
    const zone = await db.createZone(owner.id, {
      name: `Timezone Zone ${db.runId}`,
      slug: `tz-${db.runId}`,
      lat: 12.97,
      lng: 77.59,
      areaLabel: "Bengaluru",
      countryCode: "IN",
    });
    const questTitle = `Timezone deadline quest ${db.runId}`;
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO quest_instances
         (zone_id, created_by, title, goal, brief, category, rules, deliverables,
          evidence_criteria, safety_guidance, rewards, submission_deadline, voting_deadline, status)
       VALUES ($1, $2, $3, $4, $5, 'Environment', $6, $7, $8, $9, 'Digital recognition',
               '2030-01-15T03:30:00Z', '2030-01-20T03:30:00Z', 'open')
       RETURNING id`,
      [
        zone.id,
        owner.id,
        questTitle,
        "Check that quest deadlines show in each viewer's local timezone.",
        "Seed a single open quest with fixed UTC deadlines so the browser timezone formats them.",
        "Follow the Zone safety rules and never share private addresses.",
        "A short summary of the timezone check with clear evidence.",
        "Submit a short note confirming the displayed deadline time.",
        "Meet in public places and tell someone where you are going.",
      ],
    );
    const session = await openAs(browser, owner, { timezoneId: "Asia/Kolkata" });
    try {
      const page = session.page;
      await gotoReady(page, `/quests/${inserted[0].id}`);
      const deadlines = page.locator(".quest-facts").first();
      await expect(deadlines).toContainText("9:00");
      await expect(deadlines).toContainText("GMT+5:30");
      await expect(deadlines).not.toContainText("3:30");
      await expect(page.getByText("Community vote").first()).toBeVisible();
    } finally {
      await session.context.close();
    }
  });
});

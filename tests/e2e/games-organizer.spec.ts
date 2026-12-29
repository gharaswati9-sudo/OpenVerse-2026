import {
  applyMove,
  createInitialState,
  isCompleted,
  type GameMove,
  type GameType,
} from "../../src/modules/games/engines";
import { expect, gotoReady, openAs, test } from "./helpers/phase2-fixtures";

function localDateTime(date: Date): string {
  return date.toISOString().slice(0, 16);
}

function solveSlidingPuzzle(seed: string, config: Record<string, unknown>): GameMove[] {
  const initial = createInitialState("sliding_puzzle", config, seed);
  if (initial.type !== "sliding_puzzle") throw new Error("Expected sliding puzzle state");
  const size = typeof config.size === "number" ? config.size : 3;
  if (size !== 3) throw new Error("Expected the curated 3x3 board");
  const start = initial.grid.join(",");
  const goal = Array.from({ length: size * size }, (_, i) =>
    i === size * size - 1 ? 0 : i + 1,
  ).join(",");
  const queue = [start];
  const parent = new Map<string, { previous: string; tile: number }>();
  parent.set(start, { previous: "", tile: 0 });

  for (let cursor = 0; cursor < queue.length && !parent.has(goal); cursor += 1) {
    const key = queue[cursor];
    if (!key) continue;
    const grid = key.split(",").map(Number);
    const blank = grid.indexOf(0);
    const row = Math.floor(blank / size);
    const col = blank % size;
    const adjacent = [
      ...(row > 0 ? [blank - size] : []),
      ...(row < size - 1 ? [blank + size] : []),
      ...(col > 0 ? [blank - 1] : []),
      ...(col < size - 1 ? [blank + 1] : []),
    ];
    for (const tileIndex of adjacent) {
      const next = [...grid];
      const tile = next[tileIndex];
      if (tile === undefined) continue;
      next[blank] = tile;
      next[tileIndex] = 0;
      const nextKey = next.join(",");
      if (parent.has(nextKey)) continue;
      parent.set(nextKey, { previous: key, tile });
      queue.push(nextKey);
    }
  }

  if (!parent.has(goal)) throw new Error("Could not solve seeded sliding puzzle");
  const reversed: GameMove[] = [];
  let current = goal;
  while (current !== start) {
    const step = parent.get(current);
    if (!step) throw new Error("Sliding puzzle path is incomplete");
    reversed.push({ type: "move", tile: step.tile });
    current = step.previous;
  }
  return reversed.reverse();
}

function completeMoves(
  gameType: GameType,
  seed: string,
  config: Record<string, unknown>,
): GameMove[] {
  if (gameType === "sliding_puzzle") return solveSlidingPuzzle(seed, config);
  const state = createInitialState(gameType, config, seed);
  if (state.type === "memory_match") {
    const pairs = new Map<number, number[]>();
    state.cards.forEach((value, index) => pairs.set(value, [...(pairs.get(value) ?? []), index]));
    return [...pairs.values()].flatMap((cards) => [
      { type: "flip", card: cards[0] ?? -1 },
      { type: "flip", card: cards[1] ?? -1 },
    ]);
  }
  if (state.type !== "2048") throw new Error("Unexpected ranked game type");

  const directions = ["up", "left", "down", "right"] as const;
  const moves: GameMove[] = [];
  let current = state;
  for (let attempt = 0; attempt < 2_000 && !isCompleted(gameType, current); attempt += 1) {
    const legal = directions.flatMap((dir) => {
      const move: GameMove = { type: "move", dir };
      const next = applyMove(gameType, config, seed, current, move);
      return next ? [{ move, next }] : [];
    });
    if (legal.length === 0) break;
    const selected = legal[attempt % legal.length];
    if (!selected) break;
    moves.push(selected.move);
    current = selected.next as typeof current;
  }
  if (!isCompleted(gameType, current)) throw new Error("Could not finish the 2048 run");
  return moves;
}

async function playAndVerifyRankedGame(
  page: import("@playwright/test").Page,
  slug: string,
  gameType: GameType,
): Promise<void> {
  await gotoReady(page, `/games/${slug}`);
  await page.getByRole("button", { name: "Play ranked" }).click();
  await page.waitForURL(/\/games\/events\/[0-9a-f-]+\/play$/);
  await page.getByRole("button", { name: /Start attempt 1 of 20/ }).waitFor();

  const createdResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/game-sessions") &&
      response.request().method() === "POST" &&
      response.status() === 201,
  );
  await page.getByRole("button", { name: /Start attempt 1 of 20/ }).click();
  const created = (await (await createdResponse).json()) as {
    data: { seed: string; config: Record<string, unknown>; gameType: GameType };
  };
  expect(created.data.gameType).toBe(gameType);

  const moves = completeMoves(gameType, created.data.seed, created.data.config);
  await page.evaluate(async (runMoves) => {
    for (const move of runMoves) {
      const label =
        move.type === "move" && "dir" in move
          ? `Move ${move.dir}`
          : move.type === "move" && "tile" in move
            ? `Slide tile ${move.tile}`
            : `Flip card ${(move as { card: number }).card + 1}`;
      const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
        (candidate) => candidate.getAttribute("aria-label") === label,
      );
      if (!button || button.disabled) throw new Error(`Could not play move: ${label}`);
      button.click();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }, moves);
  await expect(page.getByRole("button", { name: "Submit score" })).toBeEnabled({ timeout: 60_000 });
  await page.getByRole("button", { name: "Submit score" }).click();
  await expect(page.getByRole("heading", { name: "Run submitted" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("Score verified", { exact: true })).toBeVisible();
  await expect(page.locator(".game-result-grid")).toContainText(/#\d+/);
}

test.describe("Games, Zones and administration", () => {
  test("organizer invites a member, schedules a Zone game and reviews its verified score", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    test.setTimeout(240_000);
    const owner = await db.createUser("host", `Host ${db.runId}`);
    const member = await db.createUser("player", `Player ${db.runId}`);

    const ownerSession = await openAs(browser, owner);
    const memberSession = await openAs(browser, member);
    try {
      const ownerPage = ownerSession.page;
      await gotoReady(ownerPage, "/zones/new");
      await ownerPage.fill("#zone-name", "Game circle " + db.runId);
      await ownerPage.fill("#zone-purpose", "Play weekly games together with club members.");
      await ownerPage.selectOption("#zone-category", "Environment");
      await ownerPage.fill(
        "#zone-description",
        "A welcoming club where members play weekly games and compare their verified scores together.",
      );
      await ownerPage.check("#zone-online");
      await ownerPage.selectOption("#zone-visibility", "private");
      await expect(ownerPage.locator("#zone-join-policy")).toHaveValue("invite_only");
      await ownerPage.fill(
        "#zone-safety",
        "Keep personal details private and report unsafe behaviour.",
      );
      await ownerPage.getByRole("button", { name: "Create Zone" }).click();
      await ownerPage.waitForURL("**/zones/game-circle-" + db.runId, { timeout: 25000 });
      const [zone] = await db.query<{ id: string; slug: string }>(
        "SELECT id,slug FROM zones WHERE owner_id=$1",
        [owner.id],
      );
      await gotoReady(ownerPage, "/zones/" + zone.slug + "/manage");
      await ownerPage.getByRole("button", { name: "Create invite link" }).click();
      await expect(ownerPage.getByText("New invite link (Member)")).toBeVisible();
      const inviteUrl = (await ownerPage.locator(".invite-url").textContent())?.trim() ?? "";
      const token = new URL(inviteUrl).pathname.split("/").pop();
      expect(token).toBeTruthy();

      const memberPage = memberSession.page;
      await gotoReady(memberPage, `/zones/invite/${token}`);
      await expect(memberPage.getByText("This invite is ready to use.")).toBeVisible();
      await memberPage.getByRole("button", { name: "Accept invite" }).click();
      await memberPage.waitForURL(new RegExp(`/zones/${zone.slug}$`));

      await gotoReady(ownerPage, `/games/events/new?zone=${zone.id}`);
      await ownerPage.selectOption("#game-event-game", { label: "Tic-Tac-Toe vs Sparky" });
      await ownerPage.fill("#game-event-title", `Weekly game ${db.runId}`);
      await ownerPage.fill(
        "#game-event-description",
        "A friendly Zone game for this week's meetup.",
      );
      await ownerPage.fill("#game-event-timezone", "UTC");
      const starts = new Date(Date.now() - 10 * 60_000);
      const ends = new Date(starts.getTime() + 2 * 60 * 60_000);
      await ownerPage.fill("#game-event-start", localDateTime(starts));
      await ownerPage.fill("#game-event-end", localDateTime(ends));
      await ownerPage.fill("#game-event-opens", localDateTime(starts));
      await ownerPage.fill("#game-event-closes", localDateTime(ends));
      await ownerPage.fill("#game-event-attempts", "3");
      await ownerPage.fill("#game-event-recognition", "Zone game leaderboard");
      await ownerPage.fill("#game-event-policy", "Contact the organizer if plans change.");
      const scheduled = ownerPage.waitForResponse(
        (r) => r.url().endsWith("/api/v1/game-events") && r.request().method() === "POST",
        { timeout: 15000 },
      );
      await ownerPage.getByRole("button", { name: "Schedule event" }).click();
      const response = await scheduled;
      if (!response.ok()) throw new Error(await response.text());
      await ownerPage.waitForURL(/\/games\/events\/[0-9a-f-]+$/);
      const eventId = new URL(ownerPage.url()).pathname.split("/").pop() ?? "";
      await expect(
        ownerPage.getByRole("heading", { level: 1, name: `Weekly game ${db.runId}` }),
      ).toBeVisible();

      await gotoReady(memberPage, `/games/events/${eventId}`);
      await expect(memberPage.getByRole("link", { name: "Play now" })).toBeVisible();
      await memberPage.getByRole("link", { name: "Play now" }).click();
      await expect(memberPage.getByRole("button", { name: /Start attempt/ })).toBeVisible();
      await memberPage.getByRole("button", { name: /Start attempt/ }).click();
      await memberPage.locator(".game-ttt-cell:enabled").first().waitFor();
      for (let turn = 0; turn < 6; turn += 1) {
        const playable = memberPage.getByRole("gridcell", { name: /^Play cell/ }).first();
        if ((await playable.count()) === 0) break;
        await playable.click();
        if ((await memberPage.getByRole("button", { name: "Submit score" }).count()) > 0) break;
      }
      await memberPage.getByRole("button", { name: "Submit score" }).click();
      await expect(memberPage.getByText("Score verified", { exact: true })).toBeVisible();
      await gotoReady(ownerPage, `/games/events/${eventId}`);
      await expect(ownerPage.getByRole("heading", { name: "Leaderboard (top 100)" })).toBeVisible();
      await expect(ownerPage.getByRole("link", { name: member.displayName })).toBeVisible();
      const score = await memberPage.locator(".game-result-grid .game-stat-value").innerText();
      await expect(
        ownerPage.getByRole("row").filter({ hasText: member.displayName }).locator("td").nth(2),
      ).toHaveText(score);
    } finally {
      await ownerSession.context.close();
      await memberSession.context.close();
    }
  });

  test("daily ranked runs verify scores for 2048, sliding puzzle and memory match", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    test.setTimeout(300_000);
    const player = await db.createUser("ranked", `Ranked player ${db.runId}`);
    const { context, page } = await openAs(browser, player);
    try {
      await playAndVerifyRankedGame(page, "quest-2048", "2048");
      await playAndVerifyRankedGame(page, "sliding-puzzle", "sliding_puzzle");
      await playAndVerifyRankedGame(page, "memory-match", "memory_match");
      const scores = await db.query<{ game_type: string; best_score: number }>(
        `SELECT g.game_type, s.best_score
         FROM game_scores s JOIN games g ON g.id = s.game_id
         WHERE s.user_id = $1 AND g.slug = ANY($2::text[])
         ORDER BY g.slug`,
        [player.id, ["quest-2048", "sliding-puzzle", "memory-match"]],
      );
      expect(scores).toHaveLength(3);
      expect(scores.every((score) => score.best_score >= 0)).toBe(true);
    } finally {
      await context.close();
    }
  });

  test("admin workspace has a styled navigation, data panel and narrow layout", async ({
    browser,
    db,
  }) => {
    test.skip(!db.available, "TEST_DATABASE_URL is not reachable; database-seeded E2E is skipped.");
    const admin = await db.createUser("admin", `Admin ${db.runId}`);
    await db.query("UPDATE users SET platform_role = 'admin' WHERE id = $1", [admin.id]);
    const { context, page } = await openAs(browser, admin);
    try {
      await gotoReady(page, "/admin");
      await expect(page.locator(".admin-nav")).toBeVisible();
      await expect(page.locator('.admin-nav a[href="/admin/games"]')).toBeVisible();
      await expect(page.locator(".admin-stat-grid")).toBeVisible();
      const desktop = await page
        .locator(".admin-layout")
        .evaluate((node) => getComputedStyle(node).display);
      expect(desktop).toBe("grid");
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator(".admin-nav-links")).toBeVisible();
      const mobile = await page
        .locator(".admin-nav-links")
        .evaluate((node) => getComputedStyle(node).display);
      expect(mobile).toBe("flex");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
    } finally {
      await context.close();
    }
  });
});

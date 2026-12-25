import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { AppError } from "@/lib/errors";

/**
 * Phase 3 integration tests (quest loop). Run only when TEST_DATABASE_URL
 * points at a disposable test database with all migrations applied. Every row
 * created here is scoped to a random run id and removed in afterAll.
 */

const connectionString = process.env.TEST_DATABASE_URL;
let db: Client | null = connectionString
  ? new Client({ connectionString, connectionTimeoutMillis: 5000 })
  : null;
let available = false;

if (db) {
  try {
    await db.connect();
    available = true;
  } catch {
    db = null;
  }
}

const runId = randomBytes(4).toString("hex");
const createdUserIds: string[] = [];
const createdZoneIds: string[] = [];
const createdQuestIds: string[] = [];
let userSequence = 0;

async function createTestUser(label: string): Promise<{ id: string; username: string }> {
  if (!db) throw new Error("Test database not connected");
  userSequence += 1;
  const username = `p3${label}${userSequence}_${runId}`.slice(0, 30);
  const email = `p3-${runId}-${label}-${userSequence}@example.test`;
  const result = await db.query<{ id: string }>(
    `INSERT INTO users (name, email, username, display_name, age_confirmed_at, onboarded_at, "emailVerified")
     VALUES ($1, $2, $3, $4, now(), now(), now())
     RETURNING id`,
    [`Phase Three ${label}`, email, username, `Phase Three ${label}`],
  );
  createdUserIds.push(result.rows[0].id);
  return { id: result.rows[0].id, username };
}

async function deleteAuditLogsForTest(client: Client, userIds: string[]): Promise<void> {
  await client.query("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_append_only");
  try {
    await client.query("DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])", [userIds]);
  } finally {
    await client.query("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_append_only");
  }
}

async function expectAppError(
  promise: Promise<unknown>,
  code: string,
  status: number,
): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    expect((error as AppError).status).toBe(status);
    return;
  }
  throw new Error(`Expected AppError ${code} (${status}) but the call succeeded`);
}

function futureIso(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

const zoneBase = {
  purpose: "Neighbours turning local problems into one-time quests.",
  category: "Community",
  description:
    "A test Zone for Phase 3 integration checks. Members post problems, form teams and review evidence.",
  scope: "local",
  safetyGuidance:
    "Meet in public places, tell someone where you are going and report any unsafe situation.",
  rules: [
    {
      title: "Be respectful",
      body: "Treat every member with respect and never share private addresses.",
    },
  ],
  location: { isOnline: false, areaLabel: "Bengaluru", countryCode: "IN", lat: 12.97, lng: 77.59 },
};

const questInputBase = {
  title: "",
  goal: "Organise a safe lake shore clean-up with a clear evidence trail.",
  brief:
    "Plan, run and document a community clean-up along the east shore, including safety notes and results.",
  category: "Environment",
  difficulty: "open" as const,
  rules:
    "Work in pairs, wear gloves, stay away from the water edge and never enter private property.",
  eligibility: "Open to Zone members who completed the safety briefing.",
  format: "team" as const,
  mode: "offline" as const,
  questType: "Impact" as const,
  capacity: 20,
  requiredSkills: ["Facilitation"],
  deliverables: "A short report with waste collected, photos and safety actions taken.",
  evidenceCriteria:
    "At least one photo link, a short summary and declared individual contribution.",
  safetyGuidance: "Meet at the public park gate, use gloves and stop if conditions become unsafe.",
  rewards: "Digital recognition",
  submissionDeadline: futureIso(7),
  votingDeadline: futureIso(10),
};

const suite = available ? describe : describe.skip;

suite("Phase 3 integration: the quest loop", () => {
  let zonesService: typeof import("@/modules/zones/service");
  let questsService: typeof import("@/modules/quests/service");
  let safetyService: typeof import("@/modules/safety/service");

  beforeAll(async () => {
    zonesService = await import("@/modules/zones/service");
    questsService = await import("@/modules/quests/service");
    safetyService = await import("@/modules/safety/service");
  });

  afterAll(async () => {
    if (!db) return;
    const client = db;
    try {
      if (createdUserIds.length > 0) {
        await client.query(
          "DELETE FROM job_outbox WHERE payload->>'questInstanceId' = ANY($1::text[])",
          [createdQuestIds],
        );
        await client.query("DELETE FROM job_outbox WHERE payload->>'zoneId' = ANY($1::text[])", [
          createdZoneIds,
        ]);
        await client.query(
          "DELETE FROM zones WHERE id = ANY($1::uuid[]) OR owner_id = ANY($2::uuid[])",
          [createdZoneIds, createdUserIds],
        );
        await deleteAuditLogsForTest(client, createdUserIds);
        for (const userId of createdUserIds) {
          await client.query("DELETE FROM rate_limits WHERE key LIKE '%' || $1 || '%'", [userId]);
        }
        await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [createdUserIds]);
      }
    } finally {
      await client.end();
    }
  });

  it("runs problem -> quest -> team -> submit -> review -> vote -> finalize with idempotent rewards", async () => {
    const owner = await createTestUser("owner");
    const first = await createTestUser("first");
    const second = await createTestUser("second");
    const voter = await createTestUser("voter");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Quest Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(first.id, zone.slug, {});
    await zonesService.joinZone(second.id, zone.slug, {});
    await zonesService.joinZone(voter.id, zone.slug, {});

    // 3.1 Problem board: submit, support, comment, leader transition history.
    const problem = await questsService.createProblem(first.id, {
      zoneId: zone.id,
      title: `Litter near the east gate ${runId}`,
      context: "The east gate path is covered in plastic bottles every weekend after the market.",
      category: "Environment",
      desiredOutcome: "A clean path and a repeatable weekend clean-up routine.",
      safetyConsiderations: "Avoid broken glass; use gloves and stay on the public path.",
      areaLabel: "East gate",
    });
    await questsService.supportProblem(second.id, problem.id);
    await questsService.addProblemComment(second.id, problem.id, {
      body: "I can bring gloves and two litter pickers for the team.",
    });
    await expectAppError(
      questsService.transitionProblem(first.id, problem.id, {
        status: "under_review",
        reason: "Member cannot triage",
      }),
      "NOT_FOUND",
      404,
    );
    await questsService.transitionProblem(owner.id, problem.id, {
      status: "under_review",
      reason: "Checking scope with the Zone stewards.",
    });
    await questsService.transitionProblem(owner.id, problem.id, {
      status: "accepted",
      reason: "Clear, safe and achievable in one weekend.",
    });
    const problemList = await questsService.listProblems(owner.id);
    const problemView = problemList.items.find((item) => item.id === problem.id);
    expect(problemView?.status).toBe("accepted");
    expect(problemView?.supportCount).toBe(1);
    expect(problemView?.comments).toHaveLength(1);
    expect(problemView?.history.map((entry) => entry.toStatus)).toEqual([
      "under_review",
      "accepted",
    ]);

    // 3.2 Conversion creates a linked draft and preserves history.
    const draft = await questsService.createQuest(owner.id, {
      ...questInputBase,
      title: `East gate clean-up ${runId}`,
      zoneId: zone.id,
      problemId: problem.id,
    });
    createdQuestIds.push(draft.id);
    expect(draft.status).toBe("draft");
    const link = await db!.query(
      "SELECT problem_id, quest_instance_id FROM problem_quest_links WHERE quest_instance_id = $1",
      [draft.id],
    );
    expect(link.rows[0]).toMatchObject({ problem_id: problem.id, quest_instance_id: draft.id });
    const converted = await db!.query<{ status: string }>(
      "SELECT status FROM problems WHERE id = $1",
      [problem.id],
    );
    expect(converted.rows[0]?.status).toBe("converted");
    await expectAppError(
      questsService.createQuest(owner.id, {
        ...questInputBase,
        title: `Duplicate conversion ${runId}`,
        zoneId: zone.id,
        problemId: problem.id,
      }),
      "NOT_CONVERTIBLE",
      409,
    );

    // Lifecycle + locked rules amendment later.
    await expectAppError(
      questsService.transitionQuest(owner.id, draft.id, { status: "open" }),
      "INVALID_TRANSITION",
      409,
    );
    await questsService.transitionQuest(owner.id, draft.id, { status: "published" });
    await questsService.transitionQuest(owner.id, draft.id, { status: "open" });

    // Joining.
    await questsService.joinQuest(first.id, draft.id, { action: "join" });
    await questsService.joinQuest(second.id, draft.id, { action: "join" });
    await questsService.joinQuest(voter.id, draft.id, { action: "join" });

    // 3.2 Manual teams: leader invite, accept, capacity.
    const team = await questsService.createTeam(first.id, {
      questInstanceId: draft.id,
      name: "Lake Team",
      purpose: "Clean the east gate path.",
      capacity: 2,
      skillsSought: ["Photography"],
    });
    expect(team.name).toBe("Lake Team");
    await questsService.inviteTeamMember(first.id, team.id, { inviteeId: second.id });
    const pending = await db!.query<{ id: string }>(
      "SELECT id FROM team_invitations WHERE team_id = $1 AND invitee_id = $2",
      [team.id, second.id],
    );
    const accepted = await questsService.respondTeamInvitation(second.id, pending.rows[0].id, {
      action: "accept",
    });
    expect(accepted.status).toBe("accepted");
    await expectAppError(
      questsService.teamAction(voter.id, team.id, { action: "join" }),
      "TEAM_FULL",
      409,
    );
    await expectAppError(
      questsService.teamAction(first.id, team.id, { action: "leave" }),
      "TRANSFER_REQUIRED",
      409,
    );
    await questsService.transferTeamLeadership(first.id, team.id, { toUserId: second.id });
    const teamAfterTransfer = await db!.query<{ leader_id: string }>(
      "SELECT leader_id FROM teams WHERE id = $1",
      [team.id],
    );
    expect(teamAfterTransfer.rows[0]?.leader_id).toBe(second.id);

    // 3.3 Submissions and review.
    const firstSubmission = await questsService.submitEvidence(first.id, {
      questInstanceId: draft.id,
      title: "Clean-up report",
      textContent: "We collected four bags of litter along the east gate path.",
      projectUrl: "https://example.org/reports/east-gate",
      evidence: ["https://example.org/photos/before-after"],
      contribution: "Led the team, collected litter and wrote the report.",
    });
    const secondSubmission = await questsService.submitEvidence(second.id, {
      questInstanceId: draft.id,
      title: "Safety checklist and photos",
      textContent: "Documented the safety briefing and shared before and after photos.",
      evidence: ["https://example.org/photos/checklist"],
      contribution: "Ran the safety briefing and took photos.",
    });
    await expectAppError(
      questsService.reviewSubmission(second.id, firstSubmission.id, { decision: "approved" }),
      "NOT_FOUND",
      404,
    );
    await expectAppError(
      questsService.reviewSubmission(owner.id, firstSubmission.id, { decision: "rejected" }),
      "INVALID_INPUT",
      422,
    );
    await questsService.reviewSubmission(owner.id, secondSubmission.id, {
      decision: "needs_changes",
      reason: "Please add the waste weight estimate to the summary.",
    });
    // Author revises after needs_changes.
    await questsService.submitEvidence(second.id, {
      questInstanceId: draft.id,
      title: "Safety checklist and photos",
      textContent: "Documented the safety briefing, photos and waste estimate of about 12 kg.",
      evidence: ["https://example.org/photos/checklist"],
      contribution: "Ran the safety briefing, took photos and weighed the waste.",
    });
    await questsService.reviewSubmission(owner.id, firstSubmission.id, { decision: "approved" });
    await questsService.reviewSubmission(owner.id, secondSubmission.id, { decision: "approved" });

    // 3.3 Voting: transition to voting, self-vote and eligibility checks.
    await questsService.transitionQuest(owner.id, draft.id, { status: "submissions_closed" });
    await expectAppError(
      questsService.castVote(first.id, draft.id, { submissionId: firstSubmission.id }),
      "VOTING_CLOSED",
      409,
    );
    await questsService.transitionQuest(owner.id, draft.id, { status: "review" });
    await questsService.transitionQuest(owner.id, draft.id, { status: "voting" });

    await expectAppError(
      questsService.castVote(first.id, draft.id, { submissionId: firstSubmission.id }),
      "SELF_VOTE",
      422,
    );
    // Non-participant cannot vote.
    const outsider = await createTestUser("outsider");
    await zonesService.joinZone(outsider.id, zone.slug, {});
    await expectAppError(
      questsService.castVote(outsider.id, draft.id, { submissionId: firstSubmission.id }),
      "NOT_ELIGIBLE",
      403,
    );
    await questsService.castVote(first.id, draft.id, { submissionId: secondSubmission.id });
    await questsService.castVote(second.id, draft.id, { submissionId: firstSubmission.id });
    // Voter changes vote; one row per voter per quest.
    await questsService.castVote(voter.id, draft.id, { submissionId: secondSubmission.id });
    await questsService.castVote(voter.id, draft.id, { submissionId: firstSubmission.id });
    const voteRows = await db!.query<{ voter_id: string; submission_id: string }>(
      "SELECT voter_id, submission_id FROM votes WHERE quest_instance_id = $1",
      [draft.id],
    );
    expect(voteRows.rows).toHaveLength(3);
    expect(voteRows.rows.find((row) => row.voter_id === voter.id)?.submission_id).toBe(
      firstSubmission.id,
    );
    await expect(
      db!.query(
        "INSERT INTO votes (quest_instance_id, voter_id, submission_id) VALUES ($1,$2,$3)",
        [draft.id, voter.id, secondSubmission.id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // Hidden vote totals before close.
    const beforeClose = await questsService.getQuestDetail(first.id, draft.id);
    expect(beforeClose?.submissions.every((item) => item.voteCount === null)).toBe(true);

    // 3.4 Finalization requires closed voting and authorized role.
    await expectAppError(questsService.finalizeQuest(owner.id, draft.id), "VOTING_NOT_CLOSED", 409);
    await db!.query(
      "UPDATE quest_instances SET submission_deadline = now() - interval '2 minutes', voting_deadline = now() - interval '1 minute' WHERE id = $1",
      [draft.id],
    );
    await expectAppError(questsService.finalizeQuest(first.id, draft.id), "NOT_FOUND", 404);
    const result = await questsService.finalizeQuest(owner.id, draft.id);
    expect(result?.ranking).toHaveLength(2);
    // first has 2 votes (second + voter), second has 1 vote (first).
    expect(result?.ranking[0].authorId).toBe(first.id);
    expect(result?.ranking[1].authorId).toBe(second.id);
    expect(result?.explanation).toContain("earliest final submission");

    const countRows = async () => {
      const xp = await db!.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM xp_transactions WHERE source_id = $1",
        [draft.id],
      );
      const badges = await db!.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM badge_awards WHERE source_id = $1",
        [draft.id],
      );
      const portfolio = await db!.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM portfolio_items WHERE quest_instance_id = $1",
        [draft.id],
      );
      const results = await db!.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM quest_results WHERE quest_instance_id = $1",
        [draft.id],
      );
      return {
        xp: xp.rows[0].count,
        badges: badges.rows[0].count,
        portfolio: portfolio.rows[0].count,
        results: results.rows[0].count,
      };
    };
    const firstCounts = await countRows();
    expect(firstCounts).toEqual({ xp: 2, badges: 2, portfolio: 2, results: 1 });

    // Running finalization again awards nothing twice.
    const secondRun = await questsService.finalizeQuest(owner.id, draft.id);
    expect(secondRun?.id).toBe(result?.id);
    const afterCounts = await countRows();
    expect(afterCounts).toEqual(firstCounts);

    // XP source visibility and portfolio on the member view.
    const detail = await questsService.getQuestDetail(first.id, draft.id);
    expect(detail?.result?.ranking[0].authorId).toBe(first.id);
    expect(detail?.viewerXp).toHaveLength(1);
    expect(detail?.viewerXp[0]).toMatchObject({
      amount: 100,
      reason: "Approved quest completion",
      sourceType: "quest_completion",
    });
    expect(detail?.viewerBadges.map((badge) => badge.key)).toContain("quest_completed");
    expect(detail?.viewerPortfolio).toHaveLength(1);
    expect(detail?.submissions.every((item) => item.voteCount !== null)).toBe(true);
    const growth = await questsService.getGrowthSummary(first.id);
    expect(growth.xpTotal).toBeGreaterThanOrEqual(100);
    expect(growth.portfolio).toHaveLength(1);

    // 3.5 Adjustments require platform admin and are audited.
    await expectAppError(
      questsService.adjustQuestResult(owner.id, draft.id, { reason: "No right", changes: {} }),
      "FORBIDDEN",
      403,
    );

    // Reports on problems are accepted and stored.
    const report = await safetyService.submitReport(second.id, {
      targetType: "problem",
      targetId: problem.id,
      reason: "spam",
    });
    expect(report.targetType).toBe("problem");
  });

  it("enforces Zone scoping, locked rules and amendments", async () => {
    const owner = await createTestUser("owner");
    const member = await createTestUser("member");
    const outsider = await createTestUser("out");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Scope Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(member.id, zone.slug, {});
    const privateZone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Private Scope ${runId}`,
      visibility: "private",
      joinPolicy: "invite_only",
    });
    createdZoneIds.push(privateZone.id);

    const problem = await questsService.createProblem(owner.id, {
      zoneId: zone.id,
      title: `Broken bench ${runId}`,
      context: "The park bench near the north pond has a loose board and needs a safe fix.",
      category: "Safety",
      desiredOutcome: "A safe, repaired bench installed with council approval.",
    });
    await expectAppError(questsService.supportProblem(outsider.id, problem.id), "NOT_FOUND", 404);
    await expectAppError(
      questsService.addProblemComment(outsider.id, problem.id, { body: "Trying to comment" }),
      "NOT_FOUND",
      404,
    );
    await expectAppError(
      questsService.createProblem(outsider.id, {
        zoneId: privateZone.id,
        title: "Not allowed",
        context: "This should never be created because the caller is not a Zone member.",
        category: "Safety",
        desiredOutcome: "Should fail",
      }),
      "NOT_FOUND",
      404,
    );
    const privateProblem = await questsService.createProblem(owner.id, {
      zoneId: privateZone.id,
      title: `Private issue ${runId}`,
      context: "A private Zone issue that outsiders must never see or interact with.",
      category: "Safety",
      desiredOutcome: "Keep private details inside the Zone",
    });
    const outsiderList = await questsService.listProblems(outsider.id);
    expect(outsiderList.items.map((item) => item.id)).not.toContain(privateProblem.id);
    await expectAppError(
      questsService.transitionProblem(owner.id, problem.id, {
        status: "submitted",
        reason: "Cannot move backwards to submitted",
      }),
      "INVALID_TRANSITION",
      409,
    );
    await questsService.transitionProblem(owner.id, problem.id, {
      status: "under_review",
      reason: "Checking with the parks team",
    });
    await questsService.transitionProblem(owner.id, problem.id, {
      status: "deferred",
      reason: "Waiting for the council maintenance window",
    });

    const quest = await questsService.createQuest(owner.id, {
      ...questInputBase,
      title: `Bench repair ${runId}`,
      zoneId: zone.id,
      problemId: problem.id,
      format: "individual",
    });
    createdQuestIds.push(quest.id);
    await questsService.transitionQuest(owner.id, quest.id, { status: "published" });

    // Members cannot amend or transition quests.
    await expectAppError(
      questsService.amendQuest(member.id, quest.id, {
        reason: "Member tries to edit rules",
        rules: "This change must be rejected because the member is not a Zone leader.",
      }),
      "NOT_FOUND",
      404,
    );
    const amended = await questsService.amendQuest(owner.id, quest.id, {
      reason: "Clarify the safety briefing requirement",
      rules: "Work with a partner, wear gloves and get written council approval before any repair.",
      rewards: "Digital recognition and a Zone badge",
    });
    expect(amended.version).toBe(1);
    const notices = await db!.query<{ notice_type: string }>(
      "SELECT notice_type FROM quest_notices WHERE quest_instance_id = $1",
      [quest.id],
    );
    expect(notices.rows.some((row) => row.notice_type === "amendment")).toBe(true);
    const outbox = await db!.query<{ type: string }>(
      "SELECT type FROM job_outbox WHERE payload->>'questInstanceId' = $1",
      [quest.id],
    );
    expect(outbox.rows.some((row) => row.type === "quest.amended")).toBe(true);

    // Individual quests reject teams.
    await questsService.transitionQuest(owner.id, quest.id, { status: "open" });
    await questsService.joinQuest(member.id, quest.id, { action: "join" });
    await expectAppError(
      questsService.createTeam(member.id, {
        questInstanceId: quest.id,
        name: "Not allowed",
        capacity: 2,
        skillsSought: [],
      }),
      "TEAM_NOT_ALLOWED",
      409,
    );

    // Private Zone quest is invisible to outsiders (IDOR).
    const privateQuest = await questsService.createQuest(owner.id, {
      ...questInputBase,
      title: `Private quest ${runId}`,
      zoneId: privateZone.id,
    });
    createdQuestIds.push(privateQuest.id);
    expect(await questsService.getQuestDetail(outsider.id, privateQuest.id)).toBeNull();
    await expectAppError(
      questsService.joinQuest(outsider.id, privateQuest.id, { action: "join" }),
      "NOT_FOUND",
      404,
    );
    const publicDetail = await questsService.getQuestDetail(outsider.id, quest.id);
    expect(publicDetail).not.toBeNull();
    expect(publicDetail?.submissions).toEqual([]);

    // Cancellation requires a reason and records a visible notice; terminal states stay closed.
    await expectAppError(
      questsService.transitionQuest(owner.id, quest.id, { status: "cancelled" }),
      "REASON_REQUIRED",
      422,
    );
    await questsService.transitionQuest(owner.id, quest.id, {
      status: "cancelled",
      reason: "Council approval window closed for this season.",
    });
    const cancelledNotices = await db!.query<{ notice_type: string }>(
      "SELECT notice_type FROM quest_notices WHERE quest_instance_id = $1 AND notice_type = 'cancelled'",
      [quest.id],
    );
    expect(cancelledNotices.rows.length).toBeGreaterThan(0);
    await expectAppError(
      questsService.joinQuest(owner.id, quest.id, { action: "join" }),
      "JOIN_CLOSED",
      409,
    );
    await expectAppError(
      questsService.amendQuest(owner.id, quest.id, {
        reason: "Too late to amend",
        rewards: "No reward",
      }),
      "AMENDMENT_LOCKED",
      409,
    );
  });

  it("rate limits problem creation", async () => {
    const owner = await createTestUser("rate");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Rate Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    const payload = {
      zoneId: zone.id,
      title: "Rate limit problem",
      context: "A valid problem used to exercise the per-user problem creation rate limit.",
      category: "Safety",
      desiredOutcome: "Stop after the configured limit.",
    };
    for (let index = 0; index < 20; index += 1) {
      await questsService.createProblem(owner.id, {
        ...payload,
        title: `Rate limit problem ${index}`,
      });
    }
    await expectAppError(questsService.createProblem(owner.id, payload), "RATE_LIMITED", 429);
  });
});

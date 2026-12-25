import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { AppError } from "@/lib/errors";

/**
 * Phase 3 edge integration tests: uploads/attachments, finalization rollback
 * and concurrency, and audited admin result adjustments. Runs only when
 * TEST_DATABASE_URL points at a disposable test database with all migrations.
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
  const username = `p3e${label}${userSequence}_${runId}`.slice(0, 30);
  const email = `p3e-${runId}-${label}-${userSequence}@example.test`;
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
    "A test Zone for Phase 3 edge checks. Members post problems, upload evidence and review results.",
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
  format: "individual" as const,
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

suite("Phase 3 edge integration", () => {
  let zonesService: typeof import("@/modules/zones/service");
  let questsService: typeof import("@/modules/quests/service");
  let uploadsService: typeof import("@/modules/uploads/service");

  beforeAll(async () => {
    zonesService = await import("@/modules/zones/service");
    questsService = await import("@/modules/quests/service");
    uploadsService = await import("@/modules/uploads/service");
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
        await client.query("DELETE FROM uploaded_assets WHERE owner_user_id = ANY($1::uuid[])", [
          createdUserIds,
        ]);
        await client.query("DELETE FROM result_adjustments WHERE actor_id = ANY($1::uuid[])", [
          createdUserIds,
        ]);
        for (const userId of createdUserIds) {
          await client.query("DELETE FROM rate_limits WHERE key LIKE '%' || $1 || '%'", [userId]);
        }
        await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [createdUserIds]);
      }
    } finally {
      await client.end();
    }
  });

  async function setupVotingQuest(
    label: string,
    overrides: Partial<typeof questInputBase> & { voteMode?: "none" | "community" | "hybrid" } = {},
  ) {
    const owner = await createTestUser(`${label}owner`);
    const member = await createTestUser(`${label}member`);
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Edge Zone ${label} ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(member.id, zone.slug, {});
    const quest = await questsService.createQuest(owner.id, {
      ...questInputBase,
      ...overrides,
      title: `Edge quest ${label} ${runId}`,
      zoneId: zone.id,
    });
    createdQuestIds.push(quest.id);
    await questsService.transitionQuest(owner.id, quest.id, { status: "published" });
    await questsService.transitionQuest(owner.id, quest.id, { status: "open" });
    await questsService.joinQuest(member.id, quest.id, { action: "join" });
    const submission = await questsService.submitEvidence(member.id, {
      questInstanceId: quest.id,
      title: `Edge report ${label}`,
      textContent: "Documented the task with clear evidence and a short summary.",
      evidence: ["https://example.org/photos/edge"],
      contribution: "Completed the task and wrote the report.",
    });
    await questsService.reviewSubmission(owner.id, submission.id, { decision: "approved" });
    await questsService.transitionQuest(owner.id, quest.id, { status: "submissions_closed" });
    await questsService.transitionQuest(owner.id, quest.id, { status: "review" });
    await questsService.transitionQuest(owner.id, quest.id, { status: "voting" });
    await db!.query(
      "UPDATE quest_instances SET submission_deadline = now() - interval '2 minutes', voting_deadline = now() - interval '1 minute' WHERE id = $1",
      [quest.id],
    );
    return { owner, member, zone, quest, submission };
  }

  it("authorizes problem and submission uploads, enforces quotas and returns attachments", async () => {
    const owner = await createTestUser("upowner");
    const member = await createTestUser("upmember");
    const outsider = await createTestUser("upout");
    const zone = await zonesService.createZone(owner.id, {
      ...zoneBase,
      name: `Upload Zone ${runId}`,
      visibility: "public",
      joinPolicy: "open",
    });
    createdZoneIds.push(zone.id);
    await zonesService.joinZone(member.id, zone.slug, {});

    const problem = await questsService.createProblem(owner.id, {
      zoneId: zone.id,
      title: `Photo attachment problem ${runId}`,
      context: "The broken fence near the playground needs a photo so leaders can see the damage.",
      category: "Safety",
      desiredOutcome: "A safe repair planned with clear photos of the damage.",
    });

    const problemIntent = {
      purpose: "problem_attachment" as const,
      mimeType: "image/jpeg",
      sizeBytes: 1024 * 1024,
      width: 800,
      height: 600,
    };
    await expectAppError(
      uploadsService.requestUploadSignature(outsider.id, {
        ...problemIntent,
        parentId: problem.id,
      }),
      "NOT_FOUND",
      404,
    );
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, problemIntent),
      "INVALID_INPUT",
      422,
    );
    const signed = await uploadsService.requestUploadSignature(owner.id, {
      ...problemIntent,
      parentId: problem.id,
    });
    expect(signed.folder).toBe(`zonbify/problems/${problem.id}/attachments`);
    const stored = await db!.query<{
      purpose: string;
      parent_type: string | null;
      parent_id: string | null;
      folder: string;
      status: string;
    }>(
      "SELECT purpose, parent_type, parent_id, folder, status FROM uploaded_assets WHERE id = $1",
      [signed.assetId],
    );
    expect(stored.rows[0]).toEqual({
      purpose: "problem_attachment",
      parent_type: "problem",
      parent_id: problem.id,
      folder: `zonbify/problems/${problem.id}/attachments`,
      status: "pending",
    });

    // Pending quota is per purpose and user.
    for (let index = 0; index < 4; index += 1) {
      await uploadsService.requestUploadSignature(owner.id, {
        ...problemIntent,
        parentId: problem.id,
      });
    }
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, { ...problemIntent, parentId: problem.id }),
      "UPLOAD_QUOTA",
      429,
    );

    // Linked completed attachments are read back as stripped delivery URLs.
    const problemAsset = await db!.query<{ id: string }>(
      `INSERT INTO uploaded_assets
         (owner_user_id, purpose, parent_type, parent_id, provider, provider_public_id, folder, format, bytes, width, height, status, completed_at)
       VALUES ($1, 'problem_attachment', 'problem', $2, 'cloudinary', $3, $4, 'jpg', 1000, 800, 600, 'completed', now())
       RETURNING id`,
      [
        owner.id,
        problem.id,
        `zonbify/problems/${problem.id}/attachments/zb_linked_problem`,
        `zonbify/problems/${problem.id}/attachments`,
      ],
    );
    await db!.query(
      "INSERT INTO problem_assets (problem_id, uploaded_asset_id, position) VALUES ($1, $2, 0)",
      [problem.id, problemAsset.rows[0].id],
    );
    const problemList = await questsService.listProblems(owner.id);
    const problemView = problemList.items.find((item) => item.id === problem.id);
    expect(problemView?.attachments).toHaveLength(1);
    expect(problemView?.attachments[0].assetId).toBe(problemAsset.rows[0].id);
    expect(problemView?.attachments[0].url).toContain("fl_strip_profile");
    expect(problemView?.attachments[0].url).toContain("zb_linked_problem");

    const quest = await questsService.createQuest(owner.id, {
      ...questInputBase,
      title: `Upload quest ${runId}`,
      zoneId: zone.id,
      problemId: problem.id,
    });
    createdQuestIds.push(quest.id);
    await questsService.transitionQuest(owner.id, quest.id, { status: "published" });
    await questsService.transitionQuest(owner.id, quest.id, { status: "open" });
    await questsService.joinQuest(member.id, quest.id, { action: "join" });
    const submission = await questsService.submitEvidence(member.id, {
      questInstanceId: quest.id,
      title: "Upload evidence report",
      textContent: "Collected the rubbish and took before and after photos of the path.",
      evidence: ["https://example.org/photos/upload"],
      contribution: "Led the clean-up and took the photos.",
    });

    const submissionIntent = {
      purpose: "submission_evidence" as const,
      mimeType: "image/png",
      sizeBytes: 1024 * 1024,
      width: 640,
      height: 480,
    };
    // Only the submission author can upload evidence for it (IDOR check).
    await expectAppError(
      uploadsService.requestUploadSignature(owner.id, {
        ...submissionIntent,
        parentId: submission.id,
      }),
      "NOT_FOUND",
      404,
    );
    const submissionSigned = await uploadsService.requestUploadSignature(member.id, {
      ...submissionIntent,
      parentId: submission.id,
    });
    expect(submissionSigned.folder).toBe(`zonbify/submissions/${submission.id}/evidence`);
    const subStored = await db!.query<{ purpose: string; parent_type: string }>(
      "SELECT purpose, parent_type FROM uploaded_assets WHERE id = $1",
      [submissionSigned.assetId],
    );
    expect(subStored.rows[0]).toEqual({
      purpose: "submission_evidence",
      parent_type: "submission",
    });

    // Once approved, the submission is locked and cannot take new evidence.
    await questsService.reviewSubmission(owner.id, submission.id, { decision: "approved" });
    await expectAppError(
      uploadsService.requestUploadSignature(member.id, {
        ...submissionIntent,
        parentId: submission.id,
      }),
      "FORBIDDEN",
      403,
    );

    const submissionAsset = await db!.query<{ id: string }>(
      `INSERT INTO uploaded_assets
         (owner_user_id, purpose, parent_type, parent_id, provider, provider_public_id, folder, format, bytes, width, height, status, completed_at)
       VALUES ($1, 'submission_evidence', 'submission', $2, 'cloudinary', $3, $4, 'png', 1000, 640, 480, 'completed', now())
       RETURNING id`,
      [
        member.id,
        submission.id,
        `zonbify/submissions/${submission.id}/evidence/zb_linked_submission`,
        `zonbify/submissions/${submission.id}/evidence`,
      ],
    );
    await db!.query(
      "INSERT INTO submission_assets (submission_id, uploaded_asset_id, position) VALUES ($1, $2, 0)",
      [submission.id, submissionAsset.rows[0].id],
    );
    const detail = await questsService.getQuestDetail(member.id, quest.id);
    const submissionView = detail?.submissions.find((item) => item.id === submission.id);
    expect(submissionView?.attachments).toHaveLength(1);
    expect(submissionView?.attachments[0].assetId).toBe(submissionAsset.rows[0].id);
    expect(submissionView?.attachments[0].url).toContain("zb_linked_submission");
  });

  it("rolls back a failed finalization and finalizes safely under concurrency", async () => {
    const rollback = await setupVotingQuest("rollback");
    await db!.query("DROP TRIGGER IF EXISTS p3_force_xp_failure_trg ON xp_transactions");
    await db!.query(
      `CREATE OR REPLACE FUNCTION p3_force_xp_failure() RETURNS trigger AS $$
       BEGIN
         IF NEW.source_id = '${rollback.quest.id}'::uuid THEN
           RAISE EXCEPTION 'forced xp failure';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql`,
    );
    await db!.query(
      "CREATE TRIGGER p3_force_xp_failure_trg BEFORE INSERT ON xp_transactions FOR EACH ROW EXECUTE FUNCTION p3_force_xp_failure()",
    );
    try {
      await expect(
        questsService.finalizeQuest(rollback.owner.id, rollback.quest.id),
      ).rejects.toThrow(/forced xp failure/);
    } finally {
      await db!.query("DROP TRIGGER IF EXISTS p3_force_xp_failure_trg ON xp_transactions");
      await db!.query("DROP FUNCTION IF EXISTS p3_force_xp_failure()");
    }
    const afterFail = await db!.query<{
      status: string;
      finalized_at: Date | null;
      results: number;
      xp: number;
      badges: number;
      portfolio: number;
    }>(
      `SELECT q.status, q.finalized_at,
         (SELECT COUNT(*)::int FROM quest_results WHERE quest_instance_id = $1) AS results,
         (SELECT COUNT(*)::int FROM xp_transactions WHERE source_id = $1) AS xp,
         (SELECT COUNT(*)::int FROM badge_awards WHERE source_id = $1) AS badges,
         (SELECT COUNT(*)::int FROM portfolio_items WHERE quest_instance_id = $1) AS portfolio
       FROM quest_instances q WHERE q.id = $1`,
      [rollback.quest.id],
    );
    expect(afterFail.rows[0]).toEqual({
      status: "voting",
      finalized_at: null,
      results: 0,
      xp: 0,
      badges: 0,
      portfolio: 0,
    });
    const retried = await questsService.finalizeQuest(rollback.owner.id, rollback.quest.id);
    expect(retried?.ranking).toHaveLength(1);
    const afterRetry = await db!.query<{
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
      [rollback.quest.id],
    );
    expect(afterRetry.rows[0]).toEqual({ results: 1, xp: 1, badges: 1, portfolio: 1 });

    // Concurrency: three parallel finalize calls produce one result and one reward set.
    const race = await setupVotingQuest("race");
    const settled = await Promise.allSettled([
      questsService.finalizeQuest(race.owner.id, race.quest.id),
      questsService.finalizeQuest(race.owner.id, race.quest.id),
      questsService.finalizeQuest(race.owner.id, race.quest.id),
    ]);
    expect(settled.map((item) => item.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
    const resultIds = settled.map((item) => (item.status === "fulfilled" ? item.value?.id : null));
    expect(new Set(resultIds).size).toBe(1);
    expect(resultIds[0]).toBeTruthy();
    const raceCounts = await db!.query<{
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
      [race.quest.id],
    );
    expect(raceCounts.rows[0]).toEqual({ results: 1, xp: 1, badges: 1, portfolio: 1 });
  });

  it("supports judge-only and hybrid voting modes with deterministic finalization", async () => {
    // Judge-only: castVote is rejected and ranking ignores votes, ordering by earliest submission.
    const judgeOnly = await setupVotingQuest("judge", { voteMode: "none" });
    const judgeRow = await db!.query<{ vote_mode: string }>(
      "SELECT vote_mode FROM quest_instances WHERE id = $1",
      [judgeOnly.quest.id],
    );
    expect(judgeRow.rows[0]?.vote_mode).toBe("none");
    await expectAppError(
      questsService.castVote(judgeOnly.owner.id, judgeOnly.quest.id, {
        submissionId: judgeOnly.submission.id,
      }),
      "VOTING_CLOSED",
      409,
    );
    const judgeResult = await questsService.finalizeQuest(judgeOnly.owner.id, judgeOnly.quest.id);
    expect(judgeResult?.explanation).toContain("Judge-only quest");
    expect(judgeResult?.ranking).toHaveLength(1);
    expect(judgeResult?.ranking[0]).toMatchObject({
      submissionId: judgeOnly.submission.id,
      voteCount: 0,
    });

    // Hybrid: vote mode is stored and finalization explains the weighted rule.
    const hybrid = await setupVotingQuest("hybrid", { voteMode: "hybrid" });
    const hybridRow = await db!.query<{ vote_mode: string }>(
      "SELECT vote_mode FROM quest_instances WHERE id = $1",
      [hybrid.quest.id],
    );
    expect(hybridRow.rows[0]?.vote_mode).toBe("hybrid");
    const hybridResult = await questsService.finalizeQuest(hybrid.owner.id, hybrid.quest.id);
    expect(hybridResult?.explanation).toContain("Hybrid ranking");
    expect(hybridResult?.ranking).toHaveLength(1);
  });

  it("lets a platform admin adjust a finalized result with an audited reason", async () => {
    const { owner, member, quest } = await setupVotingQuest("adjust");
    await questsService.finalizeQuest(owner.id, quest.id);
    const admin = await createTestUser("admin");
    await db!.query("UPDATE users SET platform_role = 'admin' WHERE id = $1", [admin.id]);

    await expectAppError(
      questsService.adjustQuestResult(owner.id, quest.id, {
        reason: "Owner is not a platform admin",
        changes: { note: "Must fail" },
      }),
      "FORBIDDEN",
      403,
    );
    const adjusted = await questsService.adjustQuestResult(admin.id, quest.id, {
      reason: "Reviewed tie-break explanation manually",
      changes: { note: "Tie-break checked against the rubric." },
    });
    expect(adjusted.adjusted).toBe(true);

    const adjustments = await db!.query<{ reason: string; changes: Record<string, unknown> }>(
      "SELECT reason, changes FROM result_adjustments WHERE actor_id = $1",
      [admin.id],
    );
    expect(adjustments.rows).toHaveLength(1);
    expect(adjustments.rows[0].reason).toBe("Reviewed tie-break explanation manually");
    expect(adjustments.rows[0].changes).toEqual({ note: "Tie-break checked against the rubric." });

    const audit = await db!.query<{ action: string; entity_id: string }>(
      "SELECT action, entity_id FROM audit_logs WHERE actor_user_id = $1 AND action = 'quest.result_adjusted'",
      [admin.id],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].entity_id).toBe(quest.id);

    const adminDetail = await questsService.getQuestDetail(admin.id, quest.id);
    expect(adminDetail?.viewerIsAdmin).toBe(true);
    expect(adminDetail?.result?.adjustments).toHaveLength(1);
    expect(adminDetail?.result?.adjustments[0]).toMatchObject({
      actorName: "Phase Three admin",
      reason: "Reviewed tie-break explanation manually",
    });
    const memberDetail = await questsService.getQuestDetail(member.id, quest.id);
    expect(memberDetail?.viewerIsAdmin).toBe(false);
    expect(memberDetail?.result?.adjustments).toHaveLength(1);
  });
});

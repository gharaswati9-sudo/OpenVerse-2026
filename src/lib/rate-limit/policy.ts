export const RATE_LIMIT_POLICIES = {
  usernameCheck: { limit: 30, windowSeconds: 600 },
  usernameChange: { limit: 3, windowSeconds: 86_400 },
  zoneCreate: { limit: 5, windowSeconds: 86_400 },
  zoneUpdate: { limit: 60, windowSeconds: 3_600 },
  inviteCreate: { limit: 20, windowSeconds: 86_400 },
  inviteAccept: { limit: 30, windowSeconds: 3_600 },
  joinRequest: { limit: 20, windowSeconds: 86_400 },
  reportCreate: { limit: 10, windowSeconds: 3_600 },
  blockChange: { limit: 30, windowSeconds: 3_600 },
  geocodingSearch: { limit: 40, windowSeconds: 600 },
  locationUpdate: { limit: 60, windowSeconds: 3_600 },
  discoveryQuery: { limit: 240, windowSeconds: 600 },
  activityCreate: { limit: 15, windowSeconds: 86_400 },
  activityRsvp: { limit: 60, windowSeconds: 3_600 },
  uploadSign: { limit: 30, windowSeconds: 3_600 },
  uploadComplete: { limit: 60, windowSeconds: 3_600 },
  problemCreate: { limit: 20, windowSeconds: 86_400 },
  problemComment: { limit: 60, windowSeconds: 3_600 },
  problemSupport: { limit: 60, windowSeconds: 3_600 },
  problemStatus: { limit: 60, windowSeconds: 3_600 },
  questCreate: { limit: 10, windowSeconds: 86_400 },
  questTransition: { limit: 60, windowSeconds: 3_600 },
  questAmend: { limit: 20, windowSeconds: 86_400 },
  questJoin: { limit: 60, windowSeconds: 3_600 },
  questComment: { limit: 60, windowSeconds: 3_600 },
  teamCreate: { limit: 20, windowSeconds: 86_400 },
  teamJoin: { limit: 60, windowSeconds: 3_600 },
  teamInvite: { limit: 40, windowSeconds: 3_600 },
  submissionCreate: { limit: 20, windowSeconds: 86_400 },
  submissionReview: { limit: 60, windowSeconds: 3_600 },
  voteCast: { limit: 60, windowSeconds: 3_600 },
  questFinalize: { limit: 20, windowSeconds: 3_600 },
  postCreate: { limit: 20, windowSeconds: 3_600 },
  commentCreate: { limit: 60, windowSeconds: 3_600 },
  moderationAction: { limit: 120, windowSeconds: 3_600 },
  appealCreate: { limit: 10, windowSeconds: 86_400 },
  adminConfig: { limit: 60, windowSeconds: 3_600 },
  gameEventCreate: { limit: 20, windowSeconds: 86_400 },
  gameSessionCreate: { limit: 60, windowSeconds: 3_600 },
  gameScoreSubmit: { limit: 120, windowSeconds: 3_600 },
  exportRequest: { limit: 3, windowSeconds: 86_400 },
  deletionRequest: { limit: 3, windowSeconds: 86_400 },
  notificationToggle: { limit: 120, windowSeconds: 3_600 },
} as const;

export type RateLimitPolicyName = keyof typeof RATE_LIMIT_POLICIES;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function evaluateRateLimit(
  count: number,
  limit: number,
  windowStartMs: number,
  windowSeconds: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const allowed = count <= limit;
  const remaining = Math.max(0, limit - count);
  const resetMs = windowStartMs + windowSeconds * 1000;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
  return { allowed, remaining, retryAfterSeconds };
}

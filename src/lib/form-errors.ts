export type FieldErrors = Record<string, string[]>;

const FIELD_LABELS: Record<string, string> = {
  zoneId: "Zone",
  title: "Title",
  description: "Description",
  eligibility: "Eligibility",
  timezone: "Timezone",
  startLocal: "Start time",
  endLocal: "End time",
  submissionOpensLocal: "Submissions open",
  submissionClosesLocal: "Submissions close",
  attemptLimit: "Attempt limit",
  recognition: "Recognition",
  cancellationPolicy: "Cancellation policy",
  capacity: "Capacity",
  category: "Category",
  format: "Format",
  mode: "Mode",
  visibility: "Visibility",
  joinPolicy: "Join policy",
  safetyGuidance: "Safety guidance",
  safetyNotes: "Safety notes",
  exactVenueName: "Exact venue name",
  exactVenueAddress: "Exact venue address",
  exactVenueNotes: "Venue notes",
  onlineJoinUrl: "Online link",
  hostLabel: "Host label",
  areaLabel: "Area",
  lat: "Location",
  lng: "Location",
  message: "Message",
  body: "Comment",
  reason: "Reason",
  rules: "Rules",
  rewards: "Rewards",
  username: "Username",
  displayName: "Display name",
  city: "City",
  name: "Name",
  purpose: "Purpose",
  slug: "Slug",
  sortOrder: "Sort order",
  problemId: "Problem",
  requiredSkills: "Required skills",
  deliverables: "Deliverables",
  evidenceCriteria: "Evidence criteria",
  submissionDeadline: "Submission deadline",
  votingDeadline: "Voting deadline",
  reviewDeadline: "Review deadline",
  startAt: "Start time",
  endAt: "End time",
  bio: "Short bio",
  interests: "Interests",
  skills: "Skills",
  links: "Links",
  avatar: "Profile image",
  gameId: "Game",
  gameType: "Game type",
  optIn: "Opt-in",
};

const GENERIC_VALIDATION_MESSAGE =
  /^(check the highlighted fields\.?|please check the highlighted fields\.?|invalid input\.?|validation failed\.?|one or more fields?.*)$/i;

function humanize(value: string): string {
  const spaced = value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "Field";
}

export function fieldLabel(path: string): string {
  const parts = path.split(".").filter(Boolean);
  const base = parts[parts.length - 1] ?? path;
  const parent = parts[parts.length - 2];
  const baseLabel = FIELD_LABELS[base] ?? humanize(base);
  if (parent && /^\d+$/.test(parent)) {
    const group = parts[parts.length - 3];
    const groupLabel = group ? humanize(group) : "Item";
    return `${groupLabel} ${Number(parent) + 1} ${baseLabel.toLowerCase()}`;
  }
  return FIELD_LABELS[path] ?? baseLabel;
}

export interface FieldErrorEntry {
  field: string;
  label: string;
  message: string;
}

export function fieldErrorEntries(fieldErrors?: FieldErrors): FieldErrorEntry[] {
  if (!fieldErrors) return [];
  return Object.entries(fieldErrors).flatMap(([field, messages]) =>
    (messages ?? [])
      .filter((message) => typeof message === "string" && message.trim().length > 0)
      .map((message) => ({ field, label: fieldLabel(field), message })),
  );
}

export function formatFieldErrorSummary(fieldErrors?: FieldErrors): string {
  return fieldErrorEntries(fieldErrors)
    .map((entry) => `${entry.label}: ${entry.message}`)
    .join(" ");
}

export function isGenericValidationMessage(message: string | undefined): boolean {
  return !message || GENERIC_VALIDATION_MESSAGE.test(message.trim());
}

export function readableErrorMessage(
  message: string | undefined,
  fieldErrors?: FieldErrors,
): string {
  const entries = fieldErrorEntries(fieldErrors);
  if (entries.length === 0) return message ?? "Something went wrong. Try again in a moment.";
  const details = entries.map((entry) => `${entry.label}: ${entry.message}`).join("; ");
  const trimmed = message?.trim() ?? "";
  if (isGenericValidationMessage(trimmed)) return details;
  const missing = entries.filter((entry) => !trimmed.includes(entry.message));
  return missing.length > 0
    ? `${trimmed} ${missing.map((entry) => `${entry.label}: ${entry.message}`).join("; ")}`
    : trimmed;
}

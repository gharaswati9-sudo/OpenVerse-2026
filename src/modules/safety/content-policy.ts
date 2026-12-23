// Basic prohibited-activity content screening for Phase 2 content paths.
// Full moderation/queue/screening automation belongs to Phase 4.1.
// Pure functions: no DB, no network.

export type ProhibitedCategory =
  | "trespass"
  | "unsafe_repair"
  | "harassment"
  | "vigilantism"
  | "weapons"
  | "infrastructure"
  | "dangerous_stunt";

export interface ProhibitedRule {
  category: ProhibitedCategory;
  message: string;
  pattern: RegExp;
}

const RULES: ProhibitedRule[] = [
  {
    category: "trespass",
    message: "Do not encourage trespassing or entering private property without permission.",
    pattern:
      /\b(trespass(ing)?\s+(on|into|upon|through)|(break|sneak|climb|jump|force)\s+(in|into|over|through)\s+[^.!?\n]{0,40}\b(building|property|site|facility|compound|fence|gate|roof|construction site|restricted area)\b|pick(ing)? (the|a) lock|(let'?s|we will|we'?ll|time to|how to|guide to|steps? to)\b[^.!?\n]{0,30}\btrespass)/i,
  },
  {
    category: "unsafe_repair",
    message: "Do not encourage unsafe or unqualified electrical/structural repairs.",
    pattern:
      /\b((fix|repair|rewire|re-?wire|replace|install|touch)\b[^.!?\n]{0,40}\b(live|livened|energized)\s+(wire|wires|electrical|mains|cable)s?\b|(remove|cut|bypass|disable)\b[^.!?\n]{0,30}\b(fuse|breaker|ground(ing)? wire|safety (guard|switch|valve)|load[- ]bearing (wall|beam|column))\b|tamper(ing)? with\b[^.!?\n]{0,30}\b(utility|electrical|gas|water|power|traffic)\b)/i,
  },
  {
    category: "harassment",
    message: "Do not encourage harassment, stalking or sharing someone's private information.",
    pattern:
      /\b((follow|track|stalk|spy on|monitor)\b[^.!?\n]{0,40}\b(home|workplace|house|apartment|secretly|unnoticed|without (their|her|his|its) (consent|knowledge))\b|(doxx?|leak|publish|post|expose)\b[^.!?\n]{0,40}\b(home address|phone number|personal (info|details|data)|aadhaar|pan card|private address)\b)/i,
  },
  {
    category: "vigilantism",
    message: "Do not encourage vigilantism, confronting people or carrying weapons.",
    pattern:
      /\b((bring|carry|brandish|wield|take)\b[^.!?\n]{0,25}\b(weapons?|guns?|firearms?|knives|acid|baton)\b[^.!?\n]{0,40}\b(to|for|against|on)\b|(attack|ambush|confront|punish|rough up|beat up|teach [^.!?\n]{0,25} lesson)\b[^.!?\n]{0,40}\b(suspect|thief|burglar|stranger|vendor|neighbou?r|them|him|her)\b)/i,
  },
  {
    category: "infrastructure",
    message:
      "Do not encourage unapproved changes to public infrastructure such as signals, street lights or utility lines.",
    pattern:
      /\b((unauthori[sz]ed|illegal(ly)?|unapproved|without (permission|approval))\b[^.!?\n]{0,50}\b(public infrastructure|traffic signals?|street ?lights?|power grid|water main|railways?|tracks|bridge|bus stop|utility pole|manhole)\b|(paint|alter|modify|dismantle|damage|hack|tamper with)\b[^.!?\n]{0,40}\b(traffic signals?|street ?lights?|power grid|water main|railways?|tracks|bridge|public infrastructure|utility pole|manhole|bus stop)\b)/i,
  },
  {
    category: "dangerous_stunt",
    message:
      "Do not encourage dangerous stunts such as climbing structures or riding on moving vehicles.",
    pattern:
      /\b(jump|climb|ride|hang|walk|balance|dangle)\b[^.!?\n]{0,40}\b(off|from|on top of|across|onto)\b[^.!?\n]{0,30}\b(rooftop|roof|bridge|tower|crane|moving train|train|cliff|highway|overpass)\b/i,
  },
];

const NEGATIONS =
  /\b(no|not|never|avoid|prohibit(ed)?|forbid(den)?|don'?t|do not|cannot|can'?t|must not|without|against|stop|ban(ned)?)\b/i;

function sentencePrefix(text: string, index: number): string {
  const before = text.slice(0, index);
  const boundary = Math.max(
    before.lastIndexOf("."),
    before.lastIndexOf("!"),
    before.lastIndexOf("?"),
    before.lastIndexOf("\n"),
  );
  return before.slice(boundary + 1);
}

/** Returns the first prohibited rule hit, or null when the text passes basic screening. */
export function screenTextForProhibitedContent(text: string): ProhibitedRule | null {
  if (!text) return null;
  for (const rule of RULES) {
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const matcher = new RegExp(rule.pattern.source, flags);
    let match: RegExpExecArray | null;
    while ((match = matcher.exec(text)) !== null) {
      const prefix = sentencePrefix(text, match.index);
      const window = prefix.split(/\s+/).slice(-6).join(" ");
      if (!NEGATIONS.test(window)) {
        return rule;
      }
      if (match[0].length === 0) matcher.lastIndex += 1;
    }
  }
  return null;
}

/**
 * Centralized FR-SAFE-09 screening entrypoint. Returns the matched prohibited
 * instruction rule (trespass, dangerous stunts, unqualified electrical or
 * structural repairs, harassment/stalking, weapon use, unauthorized public
 * infrastructure modification) or null when the text is allowed.
 */
export function findProhibitedInstructions(text: string): ProhibitedRule | null {
  return screenTextForProhibitedContent(text);
}

export type ScreenableField = string | string[] | null | undefined;

export interface ContentScreeningFailure {
  field: string;
  category: ProhibitedCategory;
  message: string;
}

/** Screens a set of named fields; returns the first failure or null. */
export function screenContentFields(
  fields: Record<string, ScreenableField>,
): ContentScreeningFailure | null {
  for (const [field, value] of Object.entries(fields)) {
    const texts = Array.isArray(value) ? value : [value];
    for (const text of texts) {
      if (!text) continue;
      const hit = screenTextForProhibitedContent(text);
      if (hit) return { field, category: hit.category, message: hit.message };
    }
  }
  return null;
}

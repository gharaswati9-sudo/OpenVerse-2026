export interface AdminCategory {
  id: string;
  kind: "zone" | "problem" | "quest" | "game";
  value: string;
  label: string;
  active: boolean;
  sortOrder: number;
}

export interface AdminBadge {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  criteria: Record<string, unknown>;
  evidenceRequired: boolean;
  active: boolean;
}

export interface AdminQuestTemplate {
  id: string;
  key: string;
  title: string;
  description: string;
  defaults: Record<string, unknown>;
  active: boolean;
}

export interface AdminFeatureFlag {
  key: string;
  enabled: boolean;
  description: string;
  updatedAt: string;
}

export interface AdminAnnouncement {
  id: string;
  body: string;
  tone: "info" | "warning" | "success";
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface AdminConfigData {
  categories: AdminCategory[];
  badges: AdminBadge[];
  templates: AdminQuestTemplate[];
  flags: AdminFeatureFlag[];
  announcements: AdminAnnouncement[];
}

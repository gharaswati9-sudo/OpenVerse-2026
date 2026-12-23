"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest } from "@/lib/client-api";
import { formatDateTime, toDateTimeLocal } from "@/components/admin/format";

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

function useConfigRequest() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(
    url: string,
    method: "POST" | "PATCH",
    body: unknown,
    success: string,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await apiRequest(url, { method, body });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setNotice(success);
    router.refresh();
    return true;
  }

  return { busy, notice, error, run };
}

function RequestStatus({ notice, error }: { notice: string | null; error: string | null }) {
  return (
    <>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="field-success" role="status">
          {notice}
        </p>
      ) : null}
    </>
  );
}

function parseObject(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function toIsoOrNull(value: string): string | null | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function CategoryCreateForm() {
  const id = useId();
  const [kind, setKind] = useState<AdminCategory["kind"]>("zone");
  const [value, setValue] = useState("");
  const [label, setLabel] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const { busy, notice, error, run } = useConfigRequest();

  async function submit() {
    const ok = await run(
      "/api/v1/admin/config/categories",
      "POST",
      {
        kind,
        value: value.trim(),
        label: label.trim(),
        active: true,
        sortOrder: Number(sortOrder) || 0,
      },
      "Category created.",
    );
    if (ok) {
      setValue("");
      setLabel("");
    }
  }

  return (
    <form
      className="admin-action-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-kind`}>Kind</Label>
          <Select
            id={`${id}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value as AdminCategory["kind"])}
            disabled={busy}
          >
            {["zone", "problem", "quest", "game"].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-value`}>Value</Label>
          <Input
            id={`${id}-value`}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-label`}>Label</Label>
          <Input
            id={`${id}-label`}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-sort`}>Sort order</Label>
          <Input
            id={`${id}-sort`}
            type="number"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <RequestStatus notice={notice} error={error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Add category"}
      </Button>
    </form>
  );
}

function CategoryRow({ category }: { category: AdminCategory }) {
  const id = useId();
  const [label, setLabel] = useState(category.label);
  const [sortOrder, setSortOrder] = useState(String(category.sortOrder));
  const { busy, notice, error, run } = useConfigRequest();

  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{category.label}</strong>{" "}
          <span className="muted">
            {category.kind}/{category.value}
          </span>
        </div>
        <span className={category.active ? "tag tag-success" : "tag tag-ink"}>
          {category.active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="row">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              `/api/v1/admin/config/categories/${category.id}`,
              "PATCH",
              { active: !category.active },
              "Category updated.",
            )
          }
        >
          {category.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <details className="admin-config-edit">
        <summary>Edit category</summary>
        <form
          className="admin-action-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              `/api/v1/admin/config/categories/${category.id}`,
              "PATCH",
              {
                label: label.trim(),
                sortOrder: Number(sortOrder) || 0,
                active: category.active,
              },
              "Category updated.",
            );
          }}
        >
          <div className="admin-form-grid">
            <div className="field">
              <Label htmlFor={`${id}-label`}>Label</Label>
              <Input
                id={`${id}-label`}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                disabled={busy}
              />
            </div>
            <div className="field">
              <Label htmlFor={`${id}-sort`}>Sort order</Label>
              <Input
                id={`${id}-sort`}
                type="number"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                disabled={busy}
              />
            </div>
          </div>
          <RequestStatus notice={notice} error={error} />
          <Button type="submit" variant="default" size="sm" disabled={busy}>
            Save category
          </Button>
        </form>
      </details>
    </div>
  );
}

function BadgeCreateForm() {
  const id = useId();
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState("{}");
  const [evidenceRequired, setEvidenceRequired] = useState(false);
  const { busy, notice, error, run } = useConfigRequest();
  const [parseError, setParseError] = useState<string | null>(null);

  async function submit() {
    const parsed = parseObject(criteria);
    if (!parsed) {
      setParseError("Criteria must be a JSON object.");
      return;
    }
    setParseError(null);
    const ok = await run(
      "/api/v1/admin/config/badges",
      "POST",
      {
        key: key.trim(),
        name: name.trim(),
        description: description.trim(),
        criteria: parsed,
        evidenceRequired,
      },
      "Badge version created.",
    );
    if (ok) {
      setKey("");
      setName("");
      setDescription("");
      setCriteria("{}");
    }
  }

  return (
    <form
      className="admin-action-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-key`}>Key</Label>
          <Input
            id={`${id}-key`}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="quest_completed"
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
          disabled={busy}
        />
      </div>
      <div className="field">
        <Label htmlFor={`${id}-criteria`}>Criteria (JSON object)</Label>
        <Textarea
          id={`${id}-criteria`}
          value={criteria}
          onChange={(event) => setCriteria(event.target.value)}
          rows={2}
          disabled={busy}
        />
      </div>
      <label className="admin-check">
        <input
          type="checkbox"
          checked={evidenceRequired}
          onChange={(event) => setEvidenceRequired(event.target.checked)}
          disabled={busy}
        />
        <span>Evidence required</span>
      </label>
      <RequestStatus notice={notice} error={parseError ?? error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Add new badge version"}
      </Button>
    </form>
  );
}

function BadgeRow({ badge }: { badge: AdminBadge }) {
  const { busy, notice, error, run } = useConfigRequest();
  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{badge.name}</strong>{" "}
          <span className="muted">
            {badge.key} · v{badge.version}
          </span>
          <p className="field-hint">{badge.description}</p>
        </div>
        <span className={badge.active ? "tag tag-success" : "tag tag-ink"}>
          {badge.active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="row">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              `/api/v1/admin/config/badges/${badge.id}`,
              "PATCH",
              { active: !badge.active },
              "Badge updated.",
            )
          }
        >
          {badge.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <RequestStatus notice={notice} error={error} />
    </div>
  );
}

function QuestTemplateCreateForm() {
  const id = useId();
  const [key, setKey] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [defaults, setDefaults] = useState("{}");
  const { busy, notice, error, run } = useConfigRequest();
  const [parseError, setParseError] = useState<string | null>(null);

  async function submit() {
    const parsed = parseObject(defaults);
    if (!parsed) {
      setParseError("Defaults must be a JSON object.");
      return;
    }
    setParseError(null);
    const ok = await run(
      "/api/v1/admin/config/quest-templates",
      "POST",
      {
        key: key.trim(),
        title: title.trim(),
        description: description.trim(),
        defaults: parsed,
        active: true,
      },
      "Quest template created.",
    );
    if (ok) {
      setKey("");
      setTitle("");
      setDescription("");
      setDefaults("{}");
    }
  }

  return (
    <form
      className="admin-action-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-key`}>Key</Label>
          <Input
            id={`${id}-key`}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="community-cleanup"
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-title`}>Title</Label>
          <Input
            id={`${id}-title`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          disabled={busy}
        />
      </div>
      <div className="field">
        <Label htmlFor={`${id}-defaults`}>Defaults (JSON object)</Label>
        <Textarea
          id={`${id}-defaults`}
          value={defaults}
          onChange={(event) => setDefaults(event.target.value)}
          rows={2}
          disabled={busy}
        />
      </div>
      <RequestStatus notice={notice} error={parseError ?? error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Add quest template"}
      </Button>
    </form>
  );
}

function QuestTemplateRow({ template }: { template: AdminQuestTemplate }) {
  const id = useId();
  const [title, setTitle] = useState(template.title);
  const [description, setDescription] = useState(template.description);
  const [defaults, setDefaults] = useState(JSON.stringify(template.defaults, null, 2));
  const [parseError, setParseError] = useState<string | null>(null);
  const { busy, notice, error, run } = useConfigRequest();

  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{template.title}</strong> <span className="muted">{template.key}</span>
          <p className="field-hint">{template.description}</p>
        </div>
        <span className={template.active ? "tag tag-success" : "tag tag-ink"}>
          {template.active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="row">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              `/api/v1/admin/config/quest-templates/${template.id}`,
              "PATCH",
              { active: !template.active },
              "Quest template updated.",
            )
          }
        >
          {template.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <details className="admin-config-edit">
        <summary>Edit template</summary>
        <form
          className="admin-action-form"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = parseObject(defaults);
            if (!parsed) {
              setParseError("Defaults must be a JSON object.");
              return;
            }
            setParseError(null);
            void run(
              `/api/v1/admin/config/quest-templates/${template.id}`,
              "PATCH",
              {
                title: title.trim(),
                description: description.trim(),
                defaults: parsed,
                active: template.active,
              },
              "Quest template updated.",
            );
          }}
        >
          <div className="field">
            <Label htmlFor={`${id}-title`}>Title</Label>
            <Input
              id={`${id}-title`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={busy}
            />
          </div>
          <div className="field">
            <Label htmlFor={`${id}-description`}>Description</Label>
            <Textarea
              id={`${id}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              disabled={busy}
            />
          </div>
          <div className="field">
            <Label htmlFor={`${id}-defaults`}>Defaults (JSON)</Label>
            <Textarea
              id={`${id}-defaults`}
              value={defaults}
              onChange={(event) => setDefaults(event.target.value)}
              rows={3}
              disabled={busy}
            />
          </div>
          <RequestStatus notice={notice} error={parseError ?? error} />
          <Button type="submit" variant="default" size="sm" disabled={busy}>
            Save template
          </Button>
        </form>
      </details>
    </div>
  );
}

function FeatureFlagForm() {
  const id = useId();
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [enabled, setEnabled] = useState(false);
  const { busy, notice, error, run } = useConfigRequest();

  async function submit() {
    const ok = await run(
      "/api/v1/admin/config/feature-flags",
      "PATCH",
      { key: key.trim(), enabled, description: description.trim() },
      "Feature flag saved.",
    );
    if (ok) {
      setKey("");
      setDescription("");
      setEnabled(false);
    }
  }

  return (
    <form
      className="admin-action-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-key`}>Flag key</Label>
          <Input
            id={`${id}-key`}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="feature_people_radar"
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-description`}>Description</Label>
          <Input
            id={`${id}-description`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <label className="admin-check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          disabled={busy}
        />
        <span>Enabled</span>
      </label>
      <RequestStatus notice={notice} error={error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Save feature flag"}
      </Button>
    </form>
  );
}

function FeatureFlagRow({ flag }: { flag: AdminFeatureFlag }) {
  const { busy, notice, error, run } = useConfigRequest();
  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{flag.key}</strong>
          <p className="field-hint">
            {flag.description || "No description"} · Updated {formatDateTime(flag.updatedAt)}
          </p>
        </div>
        <span className={flag.enabled ? "tag tag-success" : "tag tag-ink"}>
          {flag.enabled ? "Enabled" : "Disabled"}
        </span>
      </div>
      <div className="row">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              "/api/v1/admin/config/feature-flags",
              "PATCH",
              { key: flag.key, enabled: !flag.enabled, description: flag.description },
              "Feature flag saved.",
            )
          }
        >
          {flag.enabled ? "Disable" : "Enable"}
        </Button>
      </div>
      <RequestStatus notice={notice} error={error} />
    </div>
  );
}

function AnnouncementCreateForm() {
  const id = useId();
  const [body, setBody] = useState("");
  const [tone, setTone] = useState<AdminAnnouncement["tone"]>("info");
  const [active, setActive] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const { busy, notice, error, run } = useConfigRequest();
  const [parseError, setParseError] = useState<string | null>(null);

  async function submit() {
    const startIso = toIsoOrNull(startsAt);
    const endIso = toIsoOrNull(endsAt);
    if (startIso === null || endIso === null) {
      setParseError("Use valid start and end date-times.");
      return;
    }
    setParseError(null);
    const payload: Record<string, unknown> = { body: body.trim(), tone, active };
    if (startIso) payload.startsAt = startIso;
    if (endIso) payload.endsAt = endIso;
    const ok = await run(
      "/api/v1/admin/config/announcements",
      "POST",
      payload,
      "Announcement created.",
    );
    if (ok) {
      setBody("");
      setStartsAt("");
      setEndsAt("");
    }
  }

  return (
    <form
      className="admin-action-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <Label htmlFor={`${id}-body`}>Banner text</Label>
        <Textarea
          id={`${id}-body`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={2}
          maxLength={500}
          disabled={busy}
        />
      </div>
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-tone`}>Tone</Label>
          <Select
            id={`${id}-tone`}
            value={tone}
            onChange={(event) => setTone(event.target.value as AdminAnnouncement["tone"])}
            disabled={busy}
          >
            {["info", "warning", "success"].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-start`}>Starts at (optional)</Label>
          <Input
            id={`${id}-start`}
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-end`}>Ends at (optional)</Label>
          <Input
            id={`${id}-end`}
            type="datetime-local"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <label className="admin-check">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
          disabled={busy}
        />
        <span>Active immediately when inside the window</span>
      </label>
      <RequestStatus notice={notice} error={parseError ?? error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Add announcement"}
      </Button>
    </form>
  );
}

function AnnouncementRow({ announcement }: { announcement: AdminAnnouncement }) {
  const id = useId();
  const [body, setBody] = useState(announcement.body);
  const [tone, setTone] = useState<AdminAnnouncement["tone"]>(announcement.tone);
  const [startsAt, setStartsAt] = useState(toDateTimeLocal(announcement.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeLocal(announcement.endsAt));
  const [parseError, setParseError] = useState<string | null>(null);
  const { busy, notice, error, run } = useConfigRequest();

  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{announcement.body}</strong>
          <p className="field-hint">
            {announcement.tone} · {formatDateTime(announcement.startsAt)} →{" "}
            {formatDateTime(announcement.endsAt)}
          </p>
        </div>
        <span className={announcement.active ? "tag tag-success" : "tag tag-ink"}>
          {announcement.active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="row">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              `/api/v1/admin/config/announcements/${announcement.id}`,
              "PATCH",
              { active: !announcement.active },
              "Announcement updated.",
            )
          }
        >
          {announcement.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <details className="admin-config-edit">
        <summary>Edit announcement</summary>
        <form
          className="admin-action-form"
          onSubmit={(event) => {
            event.preventDefault();
            const startIso = toIsoOrNull(startsAt);
            const endIso = toIsoOrNull(endsAt);
            if (startIso === null || endIso === null) {
              setParseError("Use valid start and end date-times.");
              return;
            }
            setParseError(null);
            const payload: Record<string, unknown> = {
              body: body.trim(),
              tone,
              active: announcement.active,
            };
            if (startIso) payload.startsAt = startIso;
            if (endIso) payload.endsAt = endIso;
            void run(
              `/api/v1/admin/config/announcements/${announcement.id}`,
              "PATCH",
              payload,
              "Announcement updated.",
            );
          }}
        >
          <div className="field">
            <Label htmlFor={`${id}-body`}>Banner text</Label>
            <Textarea
              id={`${id}-body`}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={2}
              disabled={busy}
            />
          </div>
          <div className="admin-form-grid">
            <div className="field">
              <Label htmlFor={`${id}-tone`}>Tone</Label>
              <Select
                id={`${id}-tone`}
                value={tone}
                onChange={(event) => setTone(event.target.value as AdminAnnouncement["tone"])}
                disabled={busy}
              >
                {["info", "warning", "success"].map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <Label htmlFor={`${id}-start`}>Starts at</Label>
              <Input
                id={`${id}-start`}
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                disabled={busy}
              />
            </div>
            <div className="field">
              <Label htmlFor={`${id}-end`}>Ends at</Label>
              <Input
                id={`${id}-end`}
                type="datetime-local"
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
                disabled={busy}
              />
            </div>
          </div>
          <RequestStatus notice={notice} error={parseError ?? error} />
          <Button type="submit" variant="default" size="sm" disabled={busy}>
            Save announcement
          </Button>
        </form>
      </details>
    </div>
  );
}

export function AdminConfigManager({ initial }: { initial: AdminConfigData }) {
  return (
    <div className="admin-config-grid">
      <section className="admin-panel" aria-labelledby="admin-categories-title">
        <h2 id="admin-categories-title">Categories</h2>
        <CategoryCreateForm />
        <div className="admin-config-list">
          {initial.categories.length === 0 ? (
            <p className="muted">No platform categories configured.</p>
          ) : (
            initial.categories.map((category) => (
              <CategoryRow key={category.id} category={category} />
            ))
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-badges-title">
        <h2 id="admin-badges-title">Badge definitions</h2>
        <BadgeCreateForm />
        <div className="admin-config-list">
          {initial.badges.length === 0 ? (
            <p className="muted">No badge versions defined.</p>
          ) : (
            initial.badges.map((badge) => <BadgeRow key={badge.id} badge={badge} />)
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-templates-title">
        <h2 id="admin-templates-title">Quest templates</h2>
        <QuestTemplateCreateForm />
        <div className="admin-config-list">
          {initial.templates.length === 0 ? (
            <p className="muted">No quest templates configured.</p>
          ) : (
            initial.templates.map((template) => (
              <QuestTemplateRow key={template.id} template={template} />
            ))
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-flags-title">
        <h2 id="admin-flags-title">Feature flags</h2>
        <FeatureFlagForm />
        <div className="admin-config-list">
          {initial.flags.length === 0 ? (
            <p className="muted">No feature flags in the database.</p>
          ) : (
            initial.flags.map((flag) => <FeatureFlagRow key={flag.key} flag={flag} />)
          )}
        </div>
      </section>

      <section className="admin-panel admin-panel-wide" aria-labelledby="admin-announcements-title">
        <h2 id="admin-announcements-title">Global announcement banners</h2>
        <AnnouncementCreateForm />
        <div className="admin-config-list">
          {initial.announcements.length === 0 ? (
            <p className="muted">No announcements created.</p>
          ) : (
            initial.announcements.map((announcement) => (
              <AnnouncementRow key={announcement.id} announcement={announcement} />
            ))
          )}
        </div>
      </section>
    </div>
  );
}

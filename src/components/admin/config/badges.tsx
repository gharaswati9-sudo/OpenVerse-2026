"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import type { AdminBadge } from "./types";
import { useConfigRequest, RequestStatus, parseObject } from "./shared";

export function BadgeCreateForm() {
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

export function BadgeRow({ badge }: { badge: AdminBadge }) {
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

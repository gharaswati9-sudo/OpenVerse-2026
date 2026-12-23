"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import type { AdminQuestTemplate } from "./types";
import { useConfigRequest, RequestStatus, parseObject } from "./shared";

export function QuestTemplateCreateForm() {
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

export function QuestTemplateRow({ template }: { template: AdminQuestTemplate }) {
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

"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatDateTime, toDateTimeLocal } from "@/components/admin/format";
import type { AdminAnnouncement } from "./types";
import { useConfigRequest, RequestStatus, toIsoOrNull } from "./shared";

export function AnnouncementCreateForm() {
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

export function AnnouncementRow({ announcement }: { announcement: AdminAnnouncement }) {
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

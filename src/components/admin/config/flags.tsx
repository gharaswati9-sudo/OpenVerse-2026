"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatDateTime } from "@/components/admin/format";
import type { AdminFeatureFlag } from "./types";
import { useConfigRequest, RequestStatus } from "./shared";

export function FeatureFlagForm() {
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

export function FeatureFlagRow({ flag }: { flag: AdminFeatureFlag }) {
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

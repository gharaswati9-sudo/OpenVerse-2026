"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { CityPicker, type CitySelection } from "@/components/maps/CityPicker";
import { CoverUpload, type UploadedCover } from "@/components/uploads/CoverUpload";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError, type ApiFailure } from "@/lib/client-api";
import {
  ZONE_CATEGORIES,
  ZONE_JOIN_POLICIES,
  ZONE_JOIN_POLICY_HINTS,
  ZONE_JOIN_POLICY_LABELS,
  ZONE_SCOPE_LABELS,
  ZONE_SCOPES,
  ZONE_VISIBILITIES,
  ZONE_VISIBILITY_HINTS,
  ZONE_VISIBILITY_LABELS,
  type ZoneJoinPolicy,
  type ZoneScope,
  type ZoneVisibility,
} from "@/modules/zones/policy";
import type { ZoneDetail } from "@/modules/zones/types";

interface RuleDraft {
  title: string;
  body: string;
}

interface ZoneFormProps {
  /** Existing Zone when editing; omit for create. */
  initial?: ZoneDetail;
}

const DEFAULT_RULES: RuleDraft[] = [
  { title: "Be respectful", body: "Treat every member with respect. No harassment, hate or spam." },
];

export function ZoneForm({ initial }: ZoneFormProps) {
  const router = useRouter();
  const editing = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? "");
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [category, setCategory] = useState(initial?.category ?? ZONE_CATEGORIES[0]);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [visibility, setVisibility] = useState<ZoneVisibility>(initial?.visibility ?? "public");
  const [joinPolicy, setJoinPolicy] = useState<ZoneJoinPolicy>(initial?.joinPolicy ?? "request");
  const [scope, setScope] = useState<ZoneScope>(initial?.scope ?? "local");
  const [isOnline, setIsOnline] = useState(initial ? initial.isOnline : false);
  const [city, setCity] = useState<CitySelection | null>(() => {
    if (
      initial &&
      !initial.isOnline &&
      initial.areaLabel &&
      initial.latCoarse !== null &&
      initial.lngCoarse !== null
    ) {
      return {
        label: initial.areaLabel,
        areaLabel: initial.areaLabel,
        countryCode: initial.countryCode,
        latCoarse: initial.latCoarse,
        lngCoarse: initial.lngCoarse,
      };
    }
    return null;
  });
  const [safetyGuidance, setSafetyGuidance] = useState(initial?.safetyGuidance ?? "");
  const [rules, setRules] = useState<RuleDraft[]>(
    initial && initial.rules.length > 0
      ? initial.rules.map((rule) => ({ title: rule.title, body: rule.body }))
      : DEFAULT_RULES,
  );
  const [cover, setCover] = useState<UploadedCover | null>(() =>
    initial?.coverUrl ? { assetId: "", url: initial.coverUrl } : null,
  );
  const [coverTouched, setCoverTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  function fieldError(field: string): string | undefined {
    if (!failure) return undefined;
    const direct = firstFieldError(failure, field);
    if (direct) return direct;
    const nested = failure.fieldErrors
      ? Object.entries(failure.fieldErrors).find(
          ([key]) => key.startsWith(`${field}.`) || key.startsWith(`${field}[`),
        )
      : undefined;
    return nested?.[1]?.[0];
  }

  function updateRule(index: number, patch: Partial<RuleDraft>) {
    setRules((current) => current.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const payload = {
      name,
      purpose,
      category,
      description,
      visibility,
      joinPolicy,
      scope,
      safetyGuidance,
      rules: rules.map((rule) => ({ title: rule.title, body: rule.body })),
      ...(editing && initial
        ? {
            ...(coverTouched ? { coverAssetId: cover?.assetId || null } : {}),
            ...(isOnline
              ? { location: { isOnline: true } }
              : city
                ? {
                    location: {
                      isOnline: false,
                      areaLabel: city.areaLabel,
                      countryCode: city.countryCode ?? undefined,
                      lat: city.latCoarse,
                      lng: city.lngCoarse,
                    },
                  }
                : {}),
          }
        : {
            ...(cover?.assetId ? { coverAssetId: cover.assetId } : {}),
            ...(isOnline
              ? { location: { isOnline: true } }
              : city
                ? {
                    location: {
                      isOnline: false,
                      areaLabel: city.areaLabel,
                      countryCode: city.countryCode ?? undefined,
                      lat: city.latCoarse,
                      lng: city.lngCoarse,
                    },
                  }
                : {}),
          }),
    };
    const result =
      editing && initial
        ? await apiRequest<ZoneDetail>(`/api/v1/zones/${initial.slug}`, {
            method: "PATCH",
            body: payload,
          })
        : await apiRequest<ZoneDetail>("/api/v1/zones", { method: "POST", body: payload });
    if (!result.ok) {
      setBusy(false);
      setFailure(result);
      requestAnimationFrame(() => document.getElementById("zone-errors")?.focus());
      return;
    }
    if (editing) setBusy(false);
    router.push(`/zones/${result.data.slug}`);
    router.refresh();
  }

  return (
    <form
      className="form-grid"
      style={{ maxWidth: 760 }}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div id="zone-errors" hidden={!failure} tabIndex={-1}>
        <FormErrorSummary title="We could not save this Zone" failure={failure} />
      </div>

      <div className="field">
        <Label htmlFor="zone-name">Zone name</Label>
        <Input
          id="zone-name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(fieldError("name"))}
          required
        />
        {fieldError("name") ? <p className="field-error">{fieldError("name")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="zone-purpose">Purpose</Label>
        <Input
          id="zone-purpose"
          value={purpose}
          maxLength={160}
          placeholder="What does this Zone exist to do?"
          onChange={(event) => setPurpose(event.target.value)}
          aria-invalid={Boolean(fieldError("purpose"))}
          required
        />
        <p className="field-hint">One clear sentence, 10 to 160 characters.</p>
        {fieldError("purpose") ? <p className="field-error">{fieldError("purpose")}</p> : null}
      </div>

      <div className="toolbar-row">
        <div className="field">
          <Label htmlFor="zone-category">Category</Label>
          <Select
            id="zone-category"
            value={category}
            onChange={(event) => setCategory(event.target.value as typeof category)}
          >
            {ZONE_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          {fieldError("category") ? <p className="field-error">{fieldError("category")}</p> : null}
        </div>
        <div className="field">
          <Label htmlFor="zone-scope">Scope</Label>
          <Select
            id="zone-scope"
            value={scope}
            onChange={(event) => setScope(event.target.value as ZoneScope)}
          >
            {ZONE_SCOPES.map((item) => (
              <option key={item} value={item}>
                {ZONE_SCOPE_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="field">
        <Label htmlFor="zone-description">Description</Label>
        <Textarea
          id="zone-description"
          value={description}
          maxLength={2000}
          rows={5}
          placeholder="Who is this Zone for, what happens here and how do you work together?"
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={Boolean(fieldError("description"))}
          required
        />
        <p className="field-hint">
          At least 20 characters. Do not include private addresses or contact details.
        </p>
        {fieldError("description") ? (
          <p className="field-error">{fieldError("description")}</p>
        ) : null}
      </div>

      <div className="toolbar-row">
        <div className="field">
          <Label htmlFor="zone-visibility">Visibility</Label>
          <Select
            id="zone-visibility"
            value={visibility}
            onChange={(event) => {
              const next = event.target.value as ZoneVisibility;
              setVisibility(next);
              if (next === "private" && joinPolicy !== "invite_only") setJoinPolicy("invite_only");
            }}
          >
            {ZONE_VISIBILITIES.map((item) => (
              <option key={item} value={item}>
                {ZONE_VISIBILITY_LABELS[item]}
              </option>
            ))}
          </Select>
          <p className="field-hint">{ZONE_VISIBILITY_HINTS[visibility]}</p>
          {fieldError("visibility") ? (
            <p className="field-error">{fieldError("visibility")}</p>
          ) : null}
        </div>
        <div className="field">
          <Label htmlFor="zone-join-policy">Join policy</Label>
          <Select
            id="zone-join-policy"
            value={joinPolicy}
            onChange={(event) => setJoinPolicy(event.target.value as ZoneJoinPolicy)}
            disabled={visibility === "private"}
          >
            {ZONE_JOIN_POLICIES.map((item) => (
              <option key={item} value={item}>
                {ZONE_JOIN_POLICY_LABELS[item]}
              </option>
            ))}
          </Select>
          <p className="field-hint">
            {visibility === "private"
              ? "Private Zones only accept people through invite links."
              : ZONE_JOIN_POLICY_HINTS[joinPolicy]}
          </p>
          {fieldError("joinPolicy") ? (
            <p className="field-error">{fieldError("joinPolicy")}</p>
          ) : null}
        </div>
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label">Location</legend>
        <label className="inline-flex items-center gap-2" htmlFor="zone-online">
          <input
            id="zone-online"
            type="checkbox"
            checked={isOnline}
            onChange={(event) => setIsOnline(event.target.checked)}
          />
          <span>This Zone is online or global (no physical area)</span>
        </label>
        {!isOnline ? (
          <div style={{ marginTop: 10 }}>
            <CityPicker
              value={city}
              onChange={setCity}
              label="City or area"
              hint="We only store coarse coordinates rounded to about 1.1 km. Never share a private address."
            />
            {fieldError("location") ||
            fieldError("location.areaLabel") ||
            fieldError("location.lat") ? (
              <p className="field-error">
                {fieldError("location") ??
                  fieldError("location.areaLabel") ??
                  fieldError("location.lat")}
              </p>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      <div className="field">
        <Label htmlFor="zone-safety">Safety guidance</Label>
        <Textarea
          id="zone-safety"
          value={safetyGuidance}
          maxLength={1000}
          rows={4}
          placeholder="How should members meet safely, treat each other and report problems?"
          onChange={(event) => setSafetyGuidance(event.target.value)}
          aria-invalid={Boolean(fieldError("safetyGuidance"))}
          required
        />
        <p className="field-hint">
          At least 20 characters. Shown on the Zone page for everyone who can view it.
        </p>
        {fieldError("safetyGuidance") ? (
          <p className="field-error">{fieldError("safetyGuidance")}</p>
        ) : null}
      </div>

      <div className="rule-editor">
        <div className="section-title-row" style={{ margin: 0 }}>
          <span className="label">Zone rules</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRules((current) => [...current, { title: "", body: "" }])}
            disabled={rules.length >= 10}
          >
            <Plus size={15} aria-hidden="true" />
            Add a rule
          </Button>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          Add 1 to 10 short rules. Rules are checked for prohibited content when you save.
        </p>
        {rules.map((rule, index) => (
          <div className="rule-row" key={index}>
            <div className="rule-row-head">
              <span>Rule {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRules((current) => current.filter((_, i) => i !== index))}
                disabled={rules.length <= 1}
                aria-label={`Remove rule ${index + 1}`}
              >
                <Trash2 size={14} aria-hidden="true" />
                Remove
              </Button>
            </div>
            <Input
              value={rule.title}
              maxLength={80}
              placeholder="Rule title, e.g. Be respectful"
              aria-label={`Rule ${index + 1} title`}
              onChange={(event) => updateRule(index, { title: event.target.value })}
              aria-invalid={Boolean(
                failure?.fieldErrors?.[`rules.${index}.title`] ??
                failure?.fieldErrors?.[`rules[${index}].title`],
              )}
            />
            {failure?.fieldErrors?.[`rules.${index}.title`]?.[0] ? (
              <p className="field-error">{failure.fieldErrors[`rules.${index}.title`]?.[0]}</p>
            ) : null}
            <Textarea
              value={rule.body}
              maxLength={500}
              rows={2}
              placeholder="What does this rule mean in practice?"
              aria-label={`Rule ${index + 1} details`}
              onChange={(event) => updateRule(index, { body: event.target.value })}
              aria-invalid={Boolean(
                failure?.fieldErrors?.[`rules.${index}.body`] ??
                failure?.fieldErrors?.[`rules[${index}].body`],
              )}
            />
            {failure?.fieldErrors?.[`rules.${index}.body`]?.[0] ? (
              <p className="field-error">{failure.fieldErrors[`rules.${index}.body`]?.[0]}</p>
            ) : null}
          </div>
        ))}
        {fieldError("rules") ? <p className="field-error">{fieldError("rules")}</p> : null}
      </div>

      <CoverUpload
        value={cover}
        parentId={initial?.id}
        error={fieldError("coverAssetId")}
        onChange={(next) => {
          setCover(next);
          setCoverTouched(true);
        }}
      />

      <div className="action-bar">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Create Zone"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.push(editing && initial ? `/zones/${initial.slug}` : "/zones")}
          disabled={busy}
        >
          Cancel
        </Button>
      </div>
      <p className="field-hint">
        You become the owner. You can appoint leaders and moderators after creating the Zone.
      </p>
    </form>
  );
}

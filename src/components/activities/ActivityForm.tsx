"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { CityPicker, type CitySelection } from "@/components/maps/CityPicker";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError, type ApiFailure } from "@/lib/client-api";
import {
  ACCESSIBILITY_OPTIONS,
  ACTIVITY_FORMATS,
  ACTIVITY_FORMAT_LABELS,
  VENUE_VISIBILITIES,
  VENUE_VISIBILITY_HINTS,
  VENUE_VISIBILITY_LABELS,
  type ActivityFormat,
  type AccessibilityKey,
  type VenueVisibility,
} from "@/modules/activities/policy";
import type { ActivityDetail } from "@/modules/activities/types";
import { ZONE_CATEGORIES } from "@/modules/zones/policy";

interface HostZoneOption {
  id: string;
  name: string;
  slug: string;
}

interface ActivityFormProps {
  zones: HostZoneOption[];
  initialZoneId?: string;
}

export function ActivityForm({ zones, initialZoneId }: ActivityFormProps) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState(
    zones.some((zone) => zone.id === initialZoneId) ? (initialZoneId ?? "") : (zones[0]?.id ?? ""),
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<ActivityFormat>("offline");
  const [startLocal, setStartLocal] = useState("");
  const [endLocal, setEndLocal] = useState("");
  const [timezone, setTimezone] = useState("");
  const [capacity, setCapacity] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [hostLabel, setHostLabel] = useState("");
  const [category, setCategory] = useState<string>(ZONE_CATEGORIES[0]);
  const [accessibility, setAccessibility] = useState<AccessibilityKey[]>([]);
  const [safetyNotes, setSafetyNotes] = useState("");
  const [cancellationPolicy, setCancellationPolicy] = useState("");
  const [venueVisibility, setVenueVisibility] = useState<VenueVisibility>("rsvp");
  const [city, setCity] = useState<CitySelection | null>(null);
  const [exactVenueName, setExactVenueName] = useState("");
  const [exactVenueAddress, setExactVenueAddress] = useState("");
  const [exactVenueNotes, setExactVenueNotes] = useState("");
  const [onlineJoinUrl, setOnlineJoinUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [nowLabel, setNowLabel] = useState<string | null>(null);

  function resolveTimezone(): string {
    if (timezone.trim()) return timezone.trim();
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }

  function err(field: string): string | undefined {
    return failure ? firstFieldError(failure, field) : undefined;
  }

  useEffect(() => {
    function updateNow() {
      try {
        const tz = timezone.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        setNowLabel(
          new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            dateStyle: "medium",
            timeStyle: "short",
            timeZoneName: "short",
          }).format(new Date()),
        );
      } catch {
        setNowLabel(new Date().toLocaleString());
      }
    }
    updateNow();
    const timer = window.setInterval(updateNow, 30_000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  function toggleAccessibility(key: AccessibilityKey) {
    setAccessibility((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  async function submit() {
    setBusy(true);
    setFailure(null);
    const needsPlace = format !== "online";
    const needsLink = format !== "offline";
    const payload = {
      zoneId,
      title,
      description,
      format,
      startLocal,
      endLocal,
      timezone: resolveTimezone(),
      capacity: capacity.trim() === "" ? null : Number(capacity),
      eligibility: eligibility.trim() || undefined,
      hostLabel: hostLabel.trim() || undefined,
      category,
      accessibility,
      safetyNotes,
      cancellationPolicy,
      venueVisibility,
      ...(needsPlace && city
        ? {
            areaLabel: city.areaLabel,
            countryCode: city.countryCode ?? undefined,
            lat: city.latCoarse,
            lng: city.lngCoarse,
          }
        : {}),
      ...(needsPlace
        ? {
            exactVenueName: exactVenueName.trim() || undefined,
            exactVenueAddress: exactVenueAddress.trim() || undefined,
            exactVenueNotes: exactVenueNotes.trim() || undefined,
          }
        : {}),
      ...(needsLink ? { onlineJoinUrl: onlineJoinUrl.trim() || undefined } : {}),
    };
    const result = await apiRequest<ActivityDetail>("/api/v1/activities", {
      method: "POST",
      body: payload,
    });
    setBusy(false);
    if (!result.ok) {
      setFailure(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    router.push(`/activities/${result.data.id}`);
    router.refresh();
  }

  const needsPlace = format !== "online";
  const needsLink = format !== "offline";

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
      <FormErrorSummary title="We could not publish this activity" failure={failure} />

      <div className="field">
        <Label htmlFor="act-zone">Zone</Label>
        <Select id="act-zone" value={zoneId} onChange={(event) => setZoneId(event.target.value)}>
          {zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </Select>
        <p className="field-hint">Activities are hosted inside a Zone and follow its rules.</p>
        {err("zoneId") ? <p className="field-error">{err("zoneId")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="act-title">Title</Label>
        <Input
          id="act-title"
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={Boolean(err("title"))}
          required
        />
        {err("title") ? <p className="field-error">{err("title")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="act-description">Description</Label>
        <Textarea
          id="act-description"
          value={description}
          rows={5}
          maxLength={3000}
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={Boolean(err("description"))}
          required
        />
        <p className="field-hint">
          At least 10 characters. Describe what will happen and what to bring.
        </p>
        {err("description") ? <p className="field-error">{err("description")}</p> : null}
      </div>

      <div className="toolbar-row">
        <div className="field">
          <Label htmlFor="act-format">Format</Label>
          <Select
            id="act-format"
            value={format}
            onChange={(event) => setFormat(event.target.value as ActivityFormat)}
          >
            {ACTIVITY_FORMATS.map((item) => (
              <option key={item} value={item}>
                {ACTIVITY_FORMAT_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor="act-category">Category</Label>
          <Select
            id="act-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {ZONE_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor="act-capacity">Capacity (optional)</Label>
          <Input
            id="act-capacity"
            type="number"
            min={0}
            max={5000}
            step={1}
            value={capacity}
            placeholder="No limit"
            onChange={(event) => setCapacity(event.target.value)}
            aria-invalid={Boolean(err("capacity"))}
          />
          <p className="field-hint">Leave blank for unlimited. 0 means full (no seats).</p>
          {err("capacity") ? <p className="field-error">{err("capacity")}</p> : null}
        </div>
      </div>

      <div className="toolbar-row">
        <div className="field">
          <Label htmlFor="act-start">Starts (local time)</Label>
          <Input
            id="act-start"
            type="datetime-local"
            value={startLocal}
            onChange={(event) => setStartLocal(event.target.value)}
            aria-invalid={Boolean(err("startLocal"))}
            required
          />
          {err("startLocal") ? <p className="field-error">{err("startLocal")}</p> : null}
          {nowLabel ? (
            <p className="field-hint">
              Current time: <strong>{nowLabel}</strong>. Pick a start time after this.
            </p>
          ) : null}
        </div>
        <div className="field">
          <Label htmlFor="act-end">Ends (local time)</Label>
          <Input
            id="act-end"
            type="datetime-local"
            value={endLocal}
            onChange={(event) => setEndLocal(event.target.value)}
            aria-invalid={Boolean(err("endLocal"))}
            required
          />
          {err("endLocal") ? <p className="field-error">{err("endLocal")}</p> : null}
        </div>
        <div className="field">
          <Label htmlFor="act-timezone">Timezone</Label>
          <Input
            id="act-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            placeholder="This device's timezone"
            aria-invalid={Boolean(err("timezone"))}
          />
          <p className="field-hint">
            Leave blank to use this device&apos;s timezone, or type an IANA name like Asia/Kolkata.
          </p>
          {err("timezone") ? <p className="field-error">{err("timezone")}</p> : null}
        </div>
      </div>

      {needsPlace ? (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Approximate area (shown publicly)</legend>
          <CityPicker
            value={city}
            onChange={setCity}
            label="City or area"
            hint="Only coarse rounded coordinates are stored and shown. Never use a private home as a public venue."
          />
          {err("areaLabel") || err("lat") ? (
            <p className="field-error">{err("areaLabel") ?? err("lat")}</p>
          ) : null}
        </fieldset>
      ) : null}

      {needsPlace ? (
        <div className="stack-sm" style={{ display: "grid", gap: 12 }}>
          <div className="field">
            <Label htmlFor="act-venue-visibility">Who can see the exact venue?</Label>
            <Select
              id="act-venue-visibility"
              value={venueVisibility}
              onChange={(event) => setVenueVisibility(event.target.value as VenueVisibility)}
            >
              {VENUE_VISIBILITIES.map((item) => (
                <option key={item} value={item}>
                  {VENUE_VISIBILITY_LABELS[item]}
                </option>
              ))}
            </Select>
            <p className="field-hint">{VENUE_VISIBILITY_HINTS[venueVisibility]}</p>
          </div>
          <div className="field">
            <Label htmlFor="act-venue-name">Exact venue name (optional)</Label>
            <Input
              id="act-venue-name"
              value={exactVenueName}
              maxLength={120}
              placeholder="Community hall, library meeting room…"
              onChange={(event) => setExactVenueName(event.target.value)}
              aria-invalid={Boolean(err("exactVenueName"))}
            />
            {err("exactVenueName") ? <p className="field-error">{err("exactVenueName")}</p> : null}
          </div>
          <div className="field">
            <Label htmlFor="act-venue-address">Exact venue address (optional)</Label>
            <Textarea
              id="act-venue-address"
              value={exactVenueAddress}
              rows={2}
              maxLength={300}
              onChange={(event) => setExactVenueAddress(event.target.value)}
              aria-invalid={Boolean(err("exactVenueAddress"))}
            />
            {err("exactVenueAddress") ? (
              <p className="field-error">{err("exactVenueAddress")}</p>
            ) : null}
          </div>
          <div className="field">
            <Label htmlFor="act-venue-notes">Venue notes (optional)</Label>
            <Textarea
              id="act-venue-notes"
              value={exactVenueNotes}
              rows={2}
              maxLength={300}
              placeholder="Which entrance, floor or room to look for."
              onChange={(event) => setExactVenueNotes(event.target.value)}
              aria-invalid={Boolean(err("exactVenueNotes"))}
            />
            {err("exactVenueNotes") ? (
              <p className="field-error">{err("exactVenueNotes")}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {needsLink ? (
        <div className="field">
          <Label htmlFor="act-link">Online join link (optional)</Label>
          <Input
            id="act-link"
            type="url"
            value={onlineJoinUrl}
            maxLength={500}
            placeholder="https://meet.example.com/…"
            onChange={(event) => setOnlineJoinUrl(event.target.value)}
            aria-invalid={Boolean(err("onlineJoinUrl"))}
          />
          <p className="field-hint">
            Must be an https link. Only organizers and people with a going RSVP can see it.
          </p>
          {err("onlineJoinUrl") ? <p className="field-error">{err("onlineJoinUrl")}</p> : null}
        </div>
      ) : null}

      <div className="field">
        <span className="label">Accessibility</span>
        <div className="chip-list" role="group" aria-label="Accessibility details">
          {ACCESSIBILITY_OPTIONS.map((option) => {
            const checked = accessibility.includes(option.key);
            return (
              <button
                key={option.key}
                type="button"
                className="chip"
                aria-pressed={checked}
                onClick={() => toggleAccessibility(option.key)}
                style={checked ? { background: "var(--ink)", color: "var(--bg)" } : undefined}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {err("accessibility") ? <p className="field-error">{err("accessibility")}</p> : null}
      </div>

      <div className="toolbar-row">
        <div className="field">
          <Label htmlFor="act-host-label">Host label (optional)</Label>
          <Input
            id="act-host-label"
            value={hostLabel}
            maxLength={80}
            placeholder="e.g. Repair Circle hosts"
            onChange={(event) => setHostLabel(event.target.value)}
            aria-invalid={Boolean(err("hostLabel"))}
          />
          {err("hostLabel") ? <p className="field-error">{err("hostLabel")}</p> : null}
        </div>
        <div className="field">
          <Label htmlFor="act-eligibility">Eligibility (optional)</Label>
          <Input
            id="act-eligibility"
            value={eligibility}
            maxLength={300}
            placeholder="Who is this for? e.g. beginners welcome"
            onChange={(event) => setEligibility(event.target.value)}
            aria-invalid={Boolean(err("eligibility"))}
          />
          {err("eligibility") ? <p className="field-error">{err("eligibility")}</p> : null}
        </div>
      </div>

      <div className="field">
        <Label htmlFor="act-safety">Safety notes</Label>
        <Textarea
          id="act-safety"
          value={safetyNotes}
          rows={3}
          maxLength={1000}
          onChange={(event) => setSafetyNotes(event.target.value)}
          aria-invalid={Boolean(err("safetyNotes"))}
          required
        />
        <p className="field-hint">
          At least 20 characters. How do people stay safe and comfortable?
        </p>
        {err("safetyNotes") ? <p className="field-error">{err("safetyNotes")}</p> : null}
      </div>

      <div className="field">
        <Label htmlFor="act-cancel-policy">Cancellation policy</Label>
        <Textarea
          id="act-cancel-policy"
          value={cancellationPolicy}
          rows={2}
          maxLength={500}
          placeholder="What happens if plans change or the activity is cancelled?"
          onChange={(event) => setCancellationPolicy(event.target.value)}
          aria-invalid={Boolean(err("cancellationPolicy"))}
          required
        />
        {err("cancellationPolicy") ? (
          <p className="field-error">{err("cancellationPolicy")}</p>
        ) : null}
      </div>

      <div className="action-bar">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Publishing…" : "Publish activity"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.push("/activities")}
          disabled={busy}
        >
          Cancel
        </Button>
      </div>
      <p className="field-hint">
        Activity text is screened for prohibited instructions such as trespassing or unsafe repairs.
      </p>
    </form>
  );
}

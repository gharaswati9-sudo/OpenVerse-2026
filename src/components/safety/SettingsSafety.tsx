"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Crosshair, LocateFixed, MapPin } from "lucide-react";
import { CityPicker, type CitySelection } from "@/components/maps/CityPicker";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";
import type { LocationView } from "@/modules/discovery/types";
import type { BlockedUserRecord, MuteRecord } from "@/modules/safety/repository";

interface SettingsLocationProps {
  initialLocation: LocationView;
}

/** Location discovery controls on the Settings page (shares semantics with Radar). */
export function SettingsLocation({ initialLocation }: SettingsLocationProps) {
  const router = useRouter();
  const [location, setLocation] = useState(initialLocation);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function act(key: string, body: Record<string, unknown>, success: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ location: LocationView }>("/api/v1/me/location", {
      method: "POST",
      body,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setLocation(result.data.location);
    setNotice(success);
    router.refresh();
  }

  async function locateOnce() {
    setError(null);
    setNotice(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("This browser does not share location. Pick a city instead.");
      return;
    }
    setBusy("device");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBusy(null);
        void act(
          "device-save",
          {
            action: "use_once",
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracyMeters: Math.round(position.coords.accuracy),
          },
          "Broad area set from your location once. Only rounded coordinates were stored.",
        );
      },
      () => {
        setBusy(null);
        setError("Location permission was denied or unavailable. Pick a city instead.");
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 },
    );
  }

  function pickCity(city: CitySelection) {
    void act(
      "city",
      {
        action: "set_city",
        label: city.label,
        areaLabel: city.areaLabel,
        countryCode: city.countryCode ?? undefined,
        lat: city.latCoarse,
        lng: city.lngCoarse,
      },
      `Location set to ${city.label}.`,
    );
  }

  return (
    <div className="stack">
      <div className="card-header">
        <h2 className="card-title">Location & discovery</h2>
        <p className="card-desc">
          Location discovery is optional and uses coarse coordinates only. We never store or show
          your exact device location, and nothing runs in the background.
        </p>
      </div>

      <p className="field-hint" style={{ margin: 0 }}>
        Current setting:{" "}
        <strong>
          {!location.discoveryEnabled
            ? "Off"
            : location.latCoarse !== null
              ? `${location.cityLabel ?? "Selected area"}${
                  location.source === "device" ? " (from one-time device location)" : ""
                } · ${location.latCoarse.toFixed(2)}, ${location.lngCoarse?.toFixed(2)}`
              : "Global (online and global Zones only)"}
        </strong>
      </p>

      <div className="action-bar">
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={() => void locateOnce()}
          disabled={busy !== null}
        >
          <LocateFixed size={15} aria-hidden="true" />
          {busy === "device" ? "Finding area…" : "Use my location once"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void act("global", { action: "global" }, "Global discovery selected.")}
          disabled={busy !== null}
        >
          <Crosshair size={15} aria-hidden="true" />
          Use global discovery
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            location.discoveryEnabled
              ? void act("toggle", { action: "disable" }, "Location discovery turned off.")
              : void act("toggle", { action: "enable" }, "Location discovery turned on.")
          }
          disabled={busy !== null}
        >
          {location.discoveryEnabled ? "Turn off location discovery" : "Turn on location discovery"}
        </Button>
      </div>

      <CityPicker
        value={null}
        onChange={(selection) => {
          if (selection) pickCity(selection);
        }}
        label="Or pick a city manually"
        hint="Manual search needs no browser permission."
      />

      {location.peopleRadarAvailable ? (
        <label className="inline-flex items-center gap-2" htmlFor="settings-people-opt-in">
          <input
            id="settings-people-opt-in"
            type="checkbox"
            checked={location.peopleRadarOptIn}
            onChange={() =>
              void act(
                "people",
                { action: "people_opt_in", optIn: !location.peopleRadarOptIn },
                !location.peopleRadarOptIn ? "People layer opted in." : "People layer opted out.",
              )
            }
            disabled={busy !== null || !location.discoveryEnabled}
          />
          <span>Let opted-in members see me in the Radar people layer (distance band only)</span>
        </label>
      ) : null}

      {notice ? (
        <p className="field-success" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="field-hint" style={{ margin: 0 }}>
        <MapPin size={13} aria-hidden="true" /> See what is nearby on{" "}
        <Link href="/radar" className="text-link">
          Zone Radar
        </Link>
        .
      </p>
    </div>
  );
}

interface SettingsSafetyListsProps {
  initialBlocked: BlockedUserRecord[];
  initialMutes: MuteRecord[];
}

/** Blocked people and muted Zones/categories on the Settings page. */
export function SettingsSafetyLists({ initialBlocked, initialMutes }: SettingsSafetyListsProps) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(initialBlocked);
  const [mutes, setMutes] = useState(initialMutes);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function unblock(userId: string) {
    setBusy(`block-${userId}`);
    setError(null);
    const result = await apiRequest<BlockedUserRecord[]>(`/api/v1/blocks/${userId}`, {
      method: "DELETE",
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setBlocked(result.data);
    router.refresh();
  }

  async function unmute(muteId: string) {
    setBusy(`mute-${muteId}`);
    setError(null);
    const result = await apiRequest<MuteRecord[]>(`/api/v1/mutes/${muteId}`, { method: "DELETE" });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setMutes(result.data);
    router.refresh();
  }

  return (
    <div className="settings-grid">
      <div className="stack">
        <div className="card-header">
          <h2 className="card-title">Blocked people</h2>
          <p className="card-desc">
            Blocked people cannot see your profile or contact you, and you will not see them in
            discovery or activities.
          </p>
        </div>
        {blocked.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            You have not blocked anyone.
          </p>
        ) : (
          <ul className="safety-list">
            {blocked.map((person) => (
              <li key={person.userId}>
                <span className="inline-flex items-center gap-2">
                  <Avatar src={person.image} name={person.displayName} size="sm" />
                  <span>
                    <strong>{person.displayName}</strong>{" "}
                    <small className="muted">@{person.username}</small>
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void unblock(person.userId)}
                  disabled={busy !== null}
                >
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="stack">
        <div className="card-header">
          <h2 className="card-title">Muted Zones & categories</h2>
          <p className="card-desc">
            Muted Zones and categories are hidden from your Radar results and lists without blocking
            their members.
          </p>
        </div>
        {mutes.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            You have not muted anything.
          </p>
        ) : (
          <ul className="safety-list">
            {mutes.map((mute) => (
              <li key={mute.id}>
                <span>
                  <Badge tone="lilac">{mute.targetType === "zone" ? "Zone" : "Category"}</Badge>{" "}
                  {mute.targetType === "zone" && mute.zoneSlug ? (
                    <Link href={`/zones/${mute.zoneSlug}`} className="text-link">
                      {mute.zoneName}
                    </Link>
                  ) : (
                    <strong>{mute.zoneName ?? mute.category}</strong>
                  )}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void unmute(mute.id)}
                  disabled={busy !== null}
                >
                  Unmute
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

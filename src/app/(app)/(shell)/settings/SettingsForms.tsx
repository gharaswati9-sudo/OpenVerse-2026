"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { changeUsernameAction, updatePrivacyAction } from "@/app/(app)/(shell)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  PROFILE_FIELDS,
  VISIBILITY_LABELS,
  type ProfileField,
  type ProfileVisibility,
} from "@/lib/permissions";
import { usernameSchema } from "@/modules/users/schema";

const usernameFormSchema = z.object({ username: usernameSchema });
type UsernameFormValues = z.infer<typeof usernameFormSchema>;

export function UsernameForm({ initialUsername }: { initialUsername: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<UsernameFormValues>({
    resolver: zodResolver(usernameFormSchema),
    defaultValues: { username: initialUsername },
  });

  function onSubmit(values: UsernameFormValues) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await changeUsernameAction({ username: values.username });
        if (result.ok) {
          setMessage({ tone: "success", text: result.message ?? "Username updated." });
          reset({ username: values.username });
          router.refresh();
        } else {
          setMessage({ tone: "error", text: result.message ?? "Could not update username." });
          const fieldMessage = result.fieldErrors?.username?.[0];
          if (fieldMessage) {
            setError("username", { type: "server", message: fieldMessage });
          }
        }
      } catch {
        setMessage({
          tone: "error",
          text: "Could not update username. Check your connection and try again.",
        });
      }
    });
  }

  return (
    <form
      className="form-grid"
      style={{ maxWidth: "none" }}
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      {message ? (
        <div
          className={`form-status ${message.tone === "success" ? "form-status-success" : "form-status-error"}`}
          role={message.tone === "success" ? "status" : "alert"}
        >
          {message.text}
        </div>
      ) : null}
      <div className="field">
        <Label htmlFor="username">Username</Label>
        <Input
          id="username"
          autoComplete="username"
          maxLength={30}
          aria-invalid={Boolean(errors.username)}
          {...register("username")}
        />
        <p className="field-hint">
          3–30 lowercase letters, numbers or underscores. Your profile lives at /u/username. Changes
          are limited to 3 per day.
        </p>
        {errors.username ? (
          <p className="field-error" role="alert">
            {errors.username.message}
          </p>
        ) : null}
      </div>
      <div>
        <Button type="submit" variant="default" disabled={pending}>
          {pending ? "Saving…" : "Change username"}
        </Button>
      </div>
    </form>
  );
}

const PRIVACY_FIELDS: Record<ProfileField, { label: string; hint: string }> = {
  bio: { label: "Short bio", hint: "Shown on your public profile." },
  city_label: { label: "City or area", hint: "Approximate label only, never coordinates." },
  interests: { label: "Interests", hint: "Helps people find common ground." },
  skills: { label: "Skills", hint: "Self-reported skill levels." },
  links: { label: "Links", hint: "External links you add to your profile." },
  avatar: { label: "Profile photo", hint: "Your Google profile image." },
};

const VISIBILITIES: ProfileVisibility[] = ["public", "zone_members", "private"];

export function PrivacyForm({
  initialPrivacy,
}: {
  initialPrivacy: Record<ProfileField, ProfileVisibility>;
}) {
  const router = useRouter();
  const [privacy, setPrivacy] = useState(initialPrivacy);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  function update(field: ProfileField, visibility: ProfileVisibility) {
    setPrivacy((current) => ({ ...current, [field]: visibility }));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await updatePrivacyAction(privacy);
        if (result.ok) {
          setMessage({ tone: "success", text: result.message ?? "Privacy settings saved." });
          router.refresh();
        } else {
          setMessage({ tone: "error", text: result.message ?? "Could not save privacy settings." });
        }
      } catch {
        setMessage({
          tone: "error",
          text: "Could not save privacy settings. Check your connection and try again.",
        });
      }
    });
  }

  return (
    <form className="form-grid" style={{ maxWidth: "none" }} onSubmit={onSubmit}>
      {message ? (
        <div
          className={`form-status ${message.tone === "success" ? "form-status-success" : "form-status-error"}`}
          role={message.tone === "success" ? "status" : "alert"}
        >
          {message.text}
        </div>
      ) : null}
      <p className="field-hint">
        Zone members visibility is hidden for now because Zones open in Phase 2. Until then, choose
        Public or Only me.
      </p>
      {PROFILE_FIELDS.map((field) => {
        const meta = PRIVACY_FIELDS[field];
        const selectId = `privacy-${field}`;
        return (
          <div key={field} className="privacy-row">
            <div>
              <label className="label" htmlFor={selectId}>
                {meta.label}
              </label>
              <p className="field-hint">{meta.hint}</p>
            </div>
            <select
              id={selectId}
              className="select"
              value={privacy[field]}
              onChange={(event) => update(field, event.target.value as ProfileVisibility)}
            >
              {VISIBILITIES.map((visibility) => (
                <option key={visibility} value={visibility}>
                  {VISIBILITY_LABELS[visibility]}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save privacy settings"}
        </Button>
      </div>
    </form>
  );
}

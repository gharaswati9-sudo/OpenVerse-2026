"use client";

import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, X } from "lucide-react";
import { completeOnboardingAction, checkUsernameAction } from "@/app/(app)/onboarding/actions";
import { InterestsPicker, SkillsPicker } from "@/components/forms/ProfilePickers";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { isNextRedirect } from "@/lib/action-state";
import { Diamond } from "@/components/states/Diamond";
import {
  displayNameSchema,
  interestsSchema,
  skillsSchema,
  usernameSchema,
} from "@/modules/users/schema";

const formSchema = z.object({
  displayName: displayNameSchema,
  username: usernameSchema,
  ageConfirmed: z.boolean().refine((value) => value, "Confirm that you are 18 or older."),
  cityLabel: z.string().trim().max(80, "Keep city or area under 80 characters.").optional(),
  interests: interestsSchema,
  skills: skillsSchema,
});

type FormValues = z.infer<typeof formSchema>;

interface OnboardingFormProps {
  initialDisplayName: string;
  initialUsername: string;
  availableSkills: { name: string; slug: string }[];
}

type UsernameStatus = {
  state: "idle" | "checking" | "available" | "invalid";
  message?: string;
  value?: string;
};

export function OnboardingForm({
  initialDisplayName,
  initialUsername,
  availableSkills,
}: OnboardingFormProps) {
  const [pending, startTransition] = useTransition();
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({ state: "idle" });

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      displayName: initialDisplayName,
      username: initialUsername,
      ageConfirmed: true,
      cityLabel: "",
      interests: [],
      skills: [],
    },
  });

  const watchedUsername = useWatch({ control, name: "username" });
  const normalizedUsername = (watchedUsername ?? "").trim().toLowerCase();
  const visibleUsernameStatus: UsernameStatus =
    usernameStatus.state === "idle" || usernameStatus.value === normalizedUsername
      ? usernameStatus
      : { state: "idle" };

  async function checkUsername() {
    const rawUsername = getValues("username") ?? "";
    const value = rawUsername.trim().toLowerCase();
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      setUsernameStatus({
        state: "invalid",
        value,
        message: parsed.error.issues[0]?.message ?? "Pick a valid username.",
      });
      return;
    }
    setUsernameStatus({ state: "checking", value, message: "Checking availability…" });
    try {
      const result = await checkUsernameAction(parsed.data);
      setUsernameStatus({
        state: result.ok ? "available" : "invalid",
        value,
        message: result.message,
      });
    } catch {
      setUsernameStatus({
        state: "idle",
        value,
        message: "Could not check that username right now.",
      });
    }
  }

  function onSubmit(values: FormValues) {
    setServerMessage(null);
    startTransition(async () => {
      try {
        const result = await completeOnboardingAction({
          displayName: values.displayName,
          username: values.username,
          ageConfirmed: values.ageConfirmed,
          cityLabel: values.cityLabel?.trim() || undefined,
          interests: values.interests,
          skills: values.skills,
        });
        if (result && !result.ok) {
          setServerMessage(result.message ?? "Could not save your profile.");
          if (result.fieldErrors) {
            for (const [key, messages] of Object.entries(result.fieldErrors)) {
              const message = messages?.[0];
              if (message) {
                setError(key as keyof FormValues, { type: "server", message });
              }
            }
          }
        }
      } catch (error) {
        if (isNextRedirect(error)) throw error;
        setServerMessage("Could not save your profile. Check your connection and try again.");
      }
    });
  }

  return (
    <form className="onboarding-steps" onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverMessage ? (
        <div className="form-status form-status-error" role="alert">
          {serverMessage}
        </div>
      ) : null}

      <section className="onboarding-block" aria-labelledby="block-you">
        <div className="onboarding-block-head">
          <span className="onboarding-number" aria-hidden="true">
            1
          </span>
          <div>
            <h2 id="block-you">You</h2>
            <p>How people will find and remember you.</p>
          </div>
        </div>
        <div className="form-grid" style={{ maxWidth: "none" }}>
          <div className="field">
            <Label htmlFor="displayName">Display name</Label>
            <Input
              id="displayName"
              autoComplete="name"
              maxLength={60}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? "displayName-error" : undefined}
              {...register("displayName")}
            />
            {errors.displayName ? (
              <p id="displayName-error" className="field-error" role="alert">
                {errors.displayName.message}
              </p>
            ) : null}
          </div>

          <div className="field">
            <Label htmlFor="username">
              Username <span className="label-hint">(3–30 lowercase letters, numbers, _)</span>
            </Label>
            <Input
              id="username"
              autoComplete="username"
              inputMode="text"
              maxLength={30}
              aria-invalid={Boolean(errors.username) || visibleUsernameStatus.state === "invalid"}
              aria-describedby="username-hint username-status"
              {...register("username")}
              onBlur={(event) => {
                void register("username").onBlur?.(event);
                void checkUsername();
              }}
            />
            <p id="username-hint" className="field-hint">
              Your public profile lives at /u/<span>{watchedUsername || "username"}</span>
            </p>
            <div id="username-status" aria-live="polite">
              {visibleUsernameStatus.state === "checking" ? (
                <p className="field-hint">{visibleUsernameStatus.message}</p>
              ) : null}
              {visibleUsernameStatus.state === "available" ? (
                <p className="field-success">
                  <Check size={14} aria-hidden="true" /> {visibleUsernameStatus.message}
                </p>
              ) : null}
              {visibleUsernameStatus.state === "invalid" && visibleUsernameStatus.message ? (
                <p className="field-error">
                  <X size={14} aria-hidden="true" /> {visibleUsernameStatus.message}
                </p>
              ) : null}
            </div>
            {errors.username ? (
              <p className="field-error" role="alert">
                {errors.username.message}
              </p>
            ) : null}
          </div>

          <div className="field">
            <div className="checkbox-row">
              <input
                id="ageConfirmed"
                type="checkbox"
                aria-invalid={Boolean(errors.ageConfirmed)}
                aria-describedby={errors.ageConfirmed ? "age-error" : "age-hint"}
                {...register("ageConfirmed")}
              />
              <label htmlFor="ageConfirmed">
                I confirm that I am 18 years old or older.
                <span id="age-hint" className="field-hint">
                  Zonbify&apos;s pilot is for adults only. We store the confirmation time, not a
                  birth date.
                </span>
              </label>
            </div>
            {errors.ageConfirmed ? (
              <p id="age-error" className="field-error" role="alert">
                {errors.ageConfirmed.message}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="onboarding-block" aria-labelledby="block-interests">
        <div className="onboarding-block-head">
          <span className="onboarding-number" aria-hidden="true">
            2
          </span>
          <div>
            <h2 id="block-interests">
              What are you into? <span className="optional-tag">optional</span>
            </h2>
            <p>Pick a few or add your own. You can change these anytime.</p>
          </div>
        </div>
        <Controller
          control={control}
          name="interests"
          render={({ field }) => <InterestsPicker value={field.value} onChange={field.onChange} />}
        />
        {errors.interests ? (
          <p className="field-error" role="alert">
            {errors.interests.message}
          </p>
        ) : null}
      </section>

      <section className="onboarding-block" aria-labelledby="block-skills">
        <div className="onboarding-block-head">
          <span className="onboarding-number" aria-hidden="true">
            3
          </span>
          <div>
            <h2 id="block-skills">
              Skills you bring <span className="optional-tag">optional</span>
            </h2>
            <p>Self-reported for now, from learning to advanced.</p>
          </div>
        </div>
        <Controller
          control={control}
          name="skills"
          render={({ field }) => (
            <SkillsPicker
              value={field.value}
              onChange={field.onChange}
              availableSkills={availableSkills}
            />
          )}
        />
        {errors.skills ? (
          <p className="field-error" role="alert">
            {errors.skills.message}
          </p>
        ) : null}
      </section>

      <section className="onboarding-block" aria-labelledby="block-city">
        <div className="onboarding-block-head">
          <span className="onboarding-number" aria-hidden="true">
            4
          </span>
          <div>
            <h2 id="block-city">
              City or area <span className="optional-tag">optional</span>
            </h2>
            <p>Just a label like “Pune” or “North campus”. Never exact coordinates.</p>
          </div>
        </div>
        <div className="field" style={{ maxWidth: 360 }}>
          <Label htmlFor="cityLabel">City or area</Label>
          <Input
            id="cityLabel"
            autoComplete="address-level2"
            maxLength={80}
            placeholder="e.g. Pune"
            aria-invalid={Boolean(errors.cityLabel)}
            aria-describedby={errors.cityLabel ? "city-error" : "city-hint"}
            {...register("cityLabel")}
          />
          <p id="city-hint" className="field-hint">
            Private by default. You can change who sees it in settings.
          </p>
          {errors.cityLabel ? (
            <p id="city-error" className="field-error" role="alert">
              {errors.cityLabel.message}
            </p>
          ) : null}
        </div>
      </section>

      <div className="onboarding-submit">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "Setting up…" : "Finish setup"}
        </Button>
        {pending ? (
          <div className="row" role="status" aria-live="polite">
            <Diamond aria-hidden="true" className="diamond-inline" />
            <span className="muted">Just a moment…</span>
          </div>
        ) : null}
        <p className="field-hint">
          You can edit every field later. Optional fields can stay empty.
        </p>
      </div>
    </form>
  );
}

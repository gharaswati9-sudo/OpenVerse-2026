"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { updateProfileAction } from "@/app/(app)/(shell)/profile/actions";
import { InterestsPicker, LinksEditor, SkillsPicker } from "@/components/forms/ProfilePickers";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  displayNameSchema,
  interestsSchema,
  linksSchema,
  skillsSchema,
  type ProfileLink,
  type UserSkill,
} from "@/modules/users/schema";

const profileFormSchema = z.object({
  displayName: displayNameSchema,
  bio: z.string().trim().max(280, "Keep your bio under 280 characters.").optional(),
  cityLabel: z.string().trim().max(80, "Keep city or area under 80 characters.").optional(),
  interests: interestsSchema,
  skills: skillsSchema,
  links: linksSchema,
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

interface ProfileFormProps {
  initialDisplayName: string;
  initialBio: string;
  initialCityLabel: string;
  initialInterests: string[];
  initialSkills: UserSkill[];
  initialLinks: ProfileLink[];
  availableSkills: { name: string; slug: string }[];
}

export function ProfileForm({
  initialDisplayName,
  initialBio,
  initialCityLabel,
  initialInterests,
  initialSkills,
  initialLinks,
  availableSkills,
}: ProfileFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      displayName: initialDisplayName,
      bio: initialBio,
      cityLabel: initialCityLabel,
      interests: initialInterests,
      skills: initialSkills,
      links: initialLinks,
    },
  });

  function onSubmit(values: ProfileFormValues) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await updateProfileAction({
          displayName: values.displayName,
          bio: values.bio?.trim() || undefined,
          cityLabel: values.cityLabel?.trim() || undefined,
          interests: values.interests,
          skills: values.skills,
          links: values.links.map((link) => ({
            label: link.label.trim(),
            url: link.url.trim(),
          })),
        });
        if (result.ok) {
          setMessage({ tone: "success", text: result.message ?? "Profile saved." });
          router.refresh();
        } else {
          setMessage({ tone: "error", text: result.message ?? "Could not save your profile." });
          if (result.fieldErrors) {
            for (const [key, messages] of Object.entries(result.fieldErrors)) {
              const text = messages?.[0];
              if (text) setError(key as keyof ProfileFormValues, { type: "server", message: text });
            }
          }
        }
      } catch {
        setMessage({
          tone: "error",
          text: "Could not save your profile. Check your connection and try again.",
        });
      }
    });
  }

  return (
    <form className="form-grid" onSubmit={handleSubmit(onSubmit)} noValidate>
      {message ? (
        <div
          className={`form-status ${message.tone === "success" ? "form-status-success" : "form-status-error"}`}
          role={message.tone === "success" ? "status" : "alert"}
        >
          {message.text}
        </div>
      ) : null}

      <div className="field">
        <Label htmlFor="displayName">Display name</Label>
        <Input
          id="displayName"
          autoComplete="name"
          maxLength={60}
          aria-invalid={Boolean(errors.displayName)}
          {...register("displayName")}
        />
        {errors.displayName ? (
          <p className="field-error" role="alert">
            {errors.displayName.message}
          </p>
        ) : null}
      </div>

      <div className="field">
        <Label htmlFor="bio">
          Short bio <span className="label-hint">(up to 280 characters)</span>
        </Label>
        <Textarea
          id="bio"
          maxLength={280}
          placeholder="What are you learning, building or up for?"
          {...register("bio")}
        />
        {errors.bio ? (
          <p className="field-error" role="alert">
            {errors.bio.message}
          </p>
        ) : null}
      </div>

      <div className="field">
        <Label htmlFor="cityLabel">
          City or area <span className="label-hint">(approximate only)</span>
        </Label>
        <Input id="cityLabel" maxLength={80} placeholder="e.g. Pune" {...register("cityLabel")} />
        <p className="field-hint">A label you choose. Never exact coordinates or a home address.</p>
        {errors.cityLabel ? (
          <p className="field-error" role="alert">
            {errors.cityLabel.message}
          </p>
        ) : null}
      </div>

      <div className="field">
        <Label>Interests</Label>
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
      </div>

      <div className="field">
        <Label>Skills</Label>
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
      </div>

      <div className="field">
        <Label>Links</Label>
        <Controller
          control={control}
          name="links"
          render={({ field }) => <LinksEditor value={field.value} onChange={field.onChange} />}
        />
        {errors.links ? (
          <p className="field-error" role="alert">
            {errors.links.message ?? errors.links.root?.message}
          </p>
        ) : null}
      </div>

      <div className="row">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}

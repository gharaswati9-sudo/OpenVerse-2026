"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  INTEREST_SUGGESTIONS,
  SKILL_LEVEL_LABELS,
  SKILL_LEVELS,
  type ProfileLink,
  type SkillLevel,
  type UserSkill,
} from "@/modules/users/schema";

export function InterestsPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [custom, setCustom] = useState("");
  const [error, setError] = useState<string | null>(null);

  function toggle(interest: string) {
    setError(null);
    if (value.some((item) => item.toLowerCase() === interest.toLowerCase())) {
      onChange(value.filter((item) => item.toLowerCase() !== interest.toLowerCase()));
    } else if (value.length >= 12) {
      setError("You can pick up to 12 interests.");
    } else {
      onChange([...value, interest]);
    }
  }

  function addCustom() {
    const cleaned = custom.trim();
    if (cleaned.length < 2) {
      setError("Use at least 2 characters.");
      return;
    }
    if (cleaned.length > 40) {
      setError("Keep interests under 40 characters.");
      return;
    }
    if (value.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setError("That interest is already listed.");
      return;
    }
    if (value.length >= 12) {
      setError("You can pick up to 12 interests.");
      return;
    }
    setError(null);
    onChange([...value, cleaned]);
    setCustom("");
  }

  return (
    <div className="stack">
      <div className="suggestion-row" role="group" aria-label="Suggested interests">
        {INTEREST_SUGGESTIONS.map((interest) => {
          const active = value.some((item) => item.toLowerCase() === interest.toLowerCase());
          return (
            <button
              key={interest}
              type="button"
              className="suggestion-chip"
              aria-pressed={active}
              onClick={() => toggle(interest)}
            >
              {active ? <Check size={14} aria-hidden="true" /> : null}
              {interest}
            </button>
          );
        })}
      </div>
      {value.length > 0 ? (
        <ul className="chip-list" aria-label="Selected interests">
          {value.map((interest) => (
            <li key={interest} className="chip chip-soft">
              {interest}
              <button
                type="button"
                className="chip-remove"
                aria-label={`Remove ${interest}`}
                onClick={() => toggle(interest)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="row">
        <input
          className="input input-pill"
          style={{ maxWidth: 280 }}
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addCustom();
            }
          }}
          placeholder="Add your own interest"
          aria-label="Add your own interest"
          maxLength={40}
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={addCustom}>
          <Plus size={15} aria-hidden="true" />
          Add interest
        </button>
      </div>
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}

export function SkillsPicker({
  value,
  onChange,
  availableSkills,
}: {
  value: UserSkill[];
  onChange: (next: UserSkill[]) => void;
  availableSkills: { name: string; slug: string }[];
}) {
  const [skillName, setSkillName] = useState("");
  const [level, setLevel] = useState<SkillLevel>("learning");
  const [error, setError] = useState<string | null>(null);
  const options = availableSkills.filter(
    (skill) => !value.some((existing) => existing.name === skill.name),
  );

  function addSkill() {
    if (!skillName) {
      setError("Choose a skill first.");
      return;
    }
    if (value.length >= 15) {
      setError("You can add up to 15 skills.");
      return;
    }
    setError(null);
    onChange([...value, { name: skillName, level }]);
    setSkillName("");
    setLevel("learning");
  }

  function removeSkill(name: string) {
    onChange(value.filter((skill) => skill.name !== name));
  }

  function changeLevel(name: string, nextLevel: SkillLevel) {
    onChange(value.map((skill) => (skill.name === name ? { ...skill, level: nextLevel } : skill)));
  }

  return (
    <div className="stack">
      <div className="skill-builder-row">
        <select
          className="select"
          value={skillName}
          onChange={(event) => setSkillName(event.target.value)}
          aria-label="Skill"
        >
          <option value="">Choose a skill</option>
          {options.map((skill) => (
            <option key={skill.name} value={skill.name}>
              {skill.name}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={level}
          onChange={(event) => setLevel(event.target.value as SkillLevel)}
          aria-label="Skill level"
        >
          {SKILL_LEVELS.map((option) => (
            <option key={option} value={option}>
              {SKILL_LEVEL_LABELS[option]}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-ghost btn-sm" onClick={addSkill}>
          <Plus size={15} aria-hidden="true" />
          Add
        </button>
      </div>
      {error ? <p className="field-error">{error}</p> : null}
      {value.length > 0 ? (
        <ul className="skill-list" aria-label="Selected skills">
          {value.map((skill) => (
            <li key={skill.name} className="skill-row">
              <span>{skill.name}</span>
              <span className="row" style={{ gap: 8 }}>
                <Badge tone="lilac">{SKILL_LEVEL_LABELS[skill.level]}</Badge>
                <select
                  className="select"
                  style={{ width: "auto", minHeight: 38, padding: "4px 10px" }}
                  value={skill.level}
                  onChange={(event) => changeLevel(skill.name, event.target.value as SkillLevel)}
                  aria-label={`Level for ${skill.name}`}
                >
                  {SKILL_LEVELS.map((option) => (
                    <option key={option} value={option}>
                      {SKILL_LEVEL_LABELS[option]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-icon"
                  aria-label={`Remove ${skill.name}`}
                  onClick={() => removeSkill(skill.name)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function LinksEditor({
  value,
  onChange,
}: {
  value: ProfileLink[];
  onChange: (next: ProfileLink[]) => void;
}) {
  function update(index: number, patch: Partial<ProfileLink>) {
    onChange(value.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  }

  return (
    <div className="stack">
      {value.map((link, index) => (
        <div key={index} className="link-row">
          <input
            className="input"
            placeholder="Label (e.g. GitHub)"
            aria-label={`Link ${index + 1} label`}
            value={link.label}
            maxLength={40}
            onChange={(event) => update(index, { label: event.target.value })}
          />
          <input
            className="input"
            placeholder="https://example.com"
            aria-label={`Link ${index + 1} URL`}
            value={link.url}
            inputMode="url"
            maxLength={300}
            onChange={(event) => update(index, { url: event.target.value })}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => onChange(value.filter((_, i) => i !== index))}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
      {value.length < 5 ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onChange([...value, { label: "", url: "" }])}
        >
          <Plus size={15} aria-hidden="true" />
          Add link
        </button>
      ) : (
        <p className="field-hint">You can add up to 5 links.</p>
      )}
    </div>
  );
}

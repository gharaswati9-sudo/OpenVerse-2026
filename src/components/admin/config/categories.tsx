"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import type { AdminCategory } from "./types";
import { useConfigRequest, RequestStatus } from "./shared";

export function CategoryCreateForm() {
  const id = useId();
  const [kind, setKind] = useState<AdminCategory["kind"]>("zone");
  const [value, setValue] = useState("");
  const [label, setLabel] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const { busy, notice, error, run } = useConfigRequest();

  async function submit() {
    const ok = await run(
      "/api/v1/admin/config/categories",
      "POST",
      {
        kind,
        value: value.trim(),
        label: label.trim(),
        active: true,
        sortOrder: Number(sortOrder) || 0,
      },
      "Category created.",
    );
    if (ok) {
      setValue("");
      setLabel("");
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
          <Label htmlFor={`${id}-kind`}>Kind</Label>
          <Select
            id={`${id}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value as AdminCategory["kind"])}
            disabled={busy}
          >
            {["zone", "problem", "quest", "game"].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-value`}>Value</Label>
          <Input
            id={`${id}-value`}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-label`}>Label</Label>
          <Input
            id={`${id}-label`}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-sort`}>Sort order</Label>
          <Input
            id={`${id}-sort`}
            type="number"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <RequestStatus notice={notice} error={error} />
      <Button type="submit" variant="primary" size="sm" disabled={busy}>
        {busy ? "Saving…" : "Add category"}
      </Button>
    </form>
  );
}

export function CategoryRow({ category }: { category: AdminCategory }) {
  const id = useId();
  const [label, setLabel] = useState(category.label);
  const [sortOrder, setSortOrder] = useState(String(category.sortOrder));
  const { busy, notice, error, run } = useConfigRequest();

  return (
    <div className="admin-config-row">
      <div className="admin-config-row-main">
        <div>
          <strong>{category.label}</strong>{" "}
          <span className="muted">
            {category.kind}/{category.value}
          </span>
        </div>
        <span className={category.active ? "tag tag-success" : "tag tag-ink"}>
          {category.active ? "Active" : "Inactive"}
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
              `/api/v1/admin/config/categories/${category.id}`,
              "PATCH",
              { active: !category.active },
              "Category updated.",
            )
          }
        >
          {category.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <details className="admin-config-edit">
        <summary>Edit category</summary>
        <form
          className="admin-action-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              `/api/v1/admin/config/categories/${category.id}`,
              "PATCH",
              {
                label: label.trim(),
                sortOrder: Number(sortOrder) || 0,
                active: category.active,
              },
              "Category updated.",
            );
          }}
        >
          <div className="admin-form-grid">
            <div className="field">
              <Label htmlFor={`${id}-label`}>Label</Label>
              <Input
                id={`${id}-label`}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                disabled={busy}
              />
            </div>
            <div className="field">
              <Label htmlFor={`${id}-sort`}>Sort order</Label>
              <Input
                id={`${id}-sort`}
                type="number"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                disabled={busy}
              />
            </div>
          </div>
          <RequestStatus notice={notice} error={error} />
          <Button type="submit" variant="default" size="sm" disabled={busy}>
            Save category
          </Button>
        </form>
      </details>
    </div>
  );
}

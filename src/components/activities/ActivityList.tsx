"use client";
import { LoadingState } from "@/components/states/LoadingState";

import { useState } from "react";
import { ActivityCard } from "@/components/activities/ActivityCard";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";
import type { ActivitySummary } from "@/modules/activities/types";

interface ActivityListProps {
  initialItems: ActivitySummary[];
  initialCursor: string | null;
  view: "upcoming" | "mine";
  emptyTitle: string;
  emptyDescription: string;
}

export function ActivityList({
  initialItems,
  initialCursor,
  view,
  emptyTitle,
  emptyDescription,
}: ActivityListProps) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ view, cursor });
    const result = await apiRequest<ActivitySummary[]>(`/api/v1/activities?${params.toString()}`);
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setItems((current) => [...current, ...result.data]);
    setCursor(result.nextCursor);
  }

  if (items.length === 0) {
    return (
      <div className="state-box">
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="activity-list">
        {items.map((activity) => (
          <ActivityCard key={activity.id} activity={activity} />
        ))}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading && <LoadingState compact label="Loading activities" />}
      {cursor ? (
        <div className="row">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void loadMore()}
            disabled={loading}
          >
            {loading ? "Loading…" : "Load more activities"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

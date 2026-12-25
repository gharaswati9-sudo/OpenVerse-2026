"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { ZoneCard } from "@/components/zones/ZoneCard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { apiRequest } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { ZONE_CATEGORIES } from "@/modules/zones/policy";
import type { ZoneSummary } from "@/modules/zones/types";

interface ZonesDirectoryProps {
  initialMine: ZoneSummary[];
  initialMineCursor: string | null;
  initialPublic: ZoneSummary[];
  initialPublicCursor: string | null;
}

export function ZonesDirectory({
  initialMine,
  initialMineCursor,
  initialPublic,
  initialPublicCursor,
}: ZonesDirectoryProps) {
  const [mine, setMine] = useState(initialMine);
  const [mineCursor, setMineCursor] = useState(initialMineCursor);
  const [publicZones, setPublicZones] = useState(initialPublic);
  const [publicCursor, setPublicCursor] = useState(initialPublicCursor);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState<"mine" | "public" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const filteredMine = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return mine.filter((zone) => {
      if (category && zone.category !== category) return false;
      if (!needle) return true;
      return (
        zone.name.toLowerCase().includes(needle) ||
        zone.purpose.toLowerCase().includes(needle) ||
        zone.category.toLowerCase().includes(needle)
      );
    });
  }, [mine, query, category]);

  const initialKeyRef = useRef(`0:${query}:${category}`);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    const key = `${reloadKey}:${query}:${category}`;
    if (!hasFetchedRef.current && key === initialKeyRef.current) return;
    const timer = setTimeout(() => {
      hasFetchedRef.current = true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      void apiRequest<ZoneSummary[]>(`/api/v1/zones?${params.toString()}`, {
        signal: controller.signal,
      }).then((result) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setPublicZones(result.data);
        setPublicCursor(result.nextCursor);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, category, reloadKey]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function loadMore(kind: "mine" | "public") {
    const cursor = kind === "mine" ? mineCursor : publicCursor;
    if (!cursor) return;
    setLoadingMore(kind);
    setError(null);
    const params = new URLSearchParams({ cursor });
    if (kind === "mine") {
      params.set("mine", "1");
    } else {
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
    }
    const result = await apiRequest<ZoneSummary[]>(`/api/v1/zones?${params.toString()}`);
    setLoadingMore(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (kind === "mine") {
      setMine((current) => [...current, ...result.data]);
      setMineCursor(result.nextCursor);
    } else {
      setPublicZones((current) => [...current, ...result.data]);
      setPublicCursor(result.nextCursor);
    }
  }

  return (
    <div className="community-layout">
      <div className="toolbar" role="search" aria-label="Search public Zones">
        <div className="toolbar-row">
          <div className="field">
            <Label htmlFor="zones-search">Search public Zones</Label>
            <Input
              id="zones-search"
              type="search"
              className="input-pill"
              placeholder="Name, purpose or category"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="field field-narrow">
            <Label htmlFor="zones-category">Category</Label>
            <Select
              id="zones-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {ZONE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            variant="default"
            onClick={() => setReloadKey((value) => value + 1)}
            aria-label="Search"
          >
            <Search size={16} aria-hidden="true" />
            Search
          </Button>
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="my-zones-heading">
        <div className="section-title-row">
          <h2 id="my-zones-heading">Your Zones</h2>
          <Link
            href="/zones/new"
            className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
          >
            <Plus size={16} aria-hidden="true" />
            Create a Zone
          </Link>
        </div>
        {filteredMine.length === 0 ? (
          <div className="state-box">
            <h3>{mine.length === 0 ? "You have not joined a Zone yet" : "No matching Zones"}</h3>
            <p>
              {mine.length === 0
                ? "Create your own Zone or discover a public one below. You can also open an invite link from a member."
                : "Try a different search or category."}
            </p>
          </div>
        ) : (
          <div className="zone-grid">
            {filteredMine.map((zone) => (
              <ZoneCard key={zone.id} zone={zone} />
            ))}
          </div>
        )}
        {mineCursor ? (
          <div className="row" style={{ marginTop: 14 }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void loadMore("mine")}
              disabled={loadingMore !== null}
            >
              {loadingMore === "mine" ? "Loading…" : "Load more of your Zones"}
            </Button>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="public-zones-heading">
        <div className="section-title-row">
          <h2 id="public-zones-heading">Public Zones</h2>
          <span className="muted" role="status">
            {loading ? "Searching…" : `${publicZones.length} shown`}
          </span>
        </div>
        {publicZones.length === 0 && !loading ? (
          <div className="state-box">
            <h3>No public Zones found</h3>
            <p>Try a different search or category, or create a new Zone for your community.</p>
          </div>
        ) : (
          <div className="zone-grid" aria-busy={loading}>
            {publicZones.map((zone) => (
              <ZoneCard key={zone.id} zone={zone} />
            ))}
          </div>
        )}
        {publicCursor ? (
          <div className="row" style={{ marginTop: 14 }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void loadMore("public")}
              disabled={loadingMore !== null || loading}
            >
              {loadingMore === "public" ? "Loading…" : "Load more public Zones"}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

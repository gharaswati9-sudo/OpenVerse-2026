"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface CitySelection {
  label: string;
  areaLabel: string;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
}

interface CityPickerProps {
  value: CitySelection | null;
  onChange: (value: CitySelection | null) => void;
  label?: string;
  hint?: string;
  /** Ephemeral search for Radar (does not persist until the user chooses "Use this area"). */
  actionLabel?: string;
  onPick?: (value: CitySelection) => void;
  autoFocus?: boolean;
}

interface SearchResult {
  label: string;
  areaLabel: string;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  origin: string;
}

export function CityPicker({
  value,
  onChange,
  label = "City or area",
  hint = "Coarse coordinates only (rounded to about 1.1 km). Manual city search needs no browser location permission.",
  actionLabel,
  onPick,
  autoFocus,
}: CityPickerProps) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function runSearch(rawQuery: string) {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      setMessage("Type at least 2 characters to search.");
      setResults([]);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setMessage(null);
    const result = await apiRequest<{ results: SearchResult[] }>(
      `/api/v1/locations/search?q=${encodeURIComponent(trimmed)}`,
      { signal: controller.signal },
    );
    if (controller.signal.aborted) return;
    if (!result.ok) {
      setStatus("error");
      setMessage(result.message);
      return;
    }
    setResults(result.data.results);
    setStatus("done");
    if (result.data.results.length === 0) {
      setMessage("No places found. Try a nearby city or a different spelling.");
    }
  }

  useEffect(() => {
    if (query.trim().length < 2) return;
    const timer = setTimeout(() => {
      void runSearch(query);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  function choose(result: SearchResult) {
    const selection: CitySelection = {
      label: result.label,
      areaLabel: result.areaLabel,
      countryCode: result.countryCode,
      latCoarse: result.latCoarse,
      lngCoarse: result.lngCoarse,
    };
    if (onPick) {
      onPick(selection);
    } else {
      onChange(selection);
    }
    setResults([]);
  }

  return (
    <div className="city-picker">
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
      {value ? (
        <div className="city-selected">
          <span className="city-selected-label">
            <MapPin size={15} aria-hidden="true" />
            {value.label}
          </span>
          {!onPick || !actionLabel ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChange(null)}
              aria-label={`Clear ${value.label}`}
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="city-search-row">
        <Input
          id={inputId}
          type="search"
          value={query}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder="Search city or area, e.g. Bengaluru"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void runSearch(query);
            }
          }}
        />
        <Button
          type="button"
          variant="default"
          onClick={() => void runSearch(query)}
          disabled={status === "loading"}
        >
          <Search size={16} aria-hidden="true" />
          {status === "loading" ? "Searching…" : "Search"}
        </Button>
      </div>
      <p className="field-hint">{hint}</p>
      {message ? (
        <p className="field-hint" role={status === "error" ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
      {results.length > 0 ? (
        <ul className="city-results" aria-label="Place results">
          {results.map((result) => (
            <li key={`${result.label}-${result.latCoarse}-${result.lngCoarse}`}>
              <button type="button" className="city-result" onClick={() => choose(result)}>
                <span>
                  <strong>{result.label}</strong>
                  <small>
                    Coarse area {result.latCoarse.toFixed(2)}, {result.lngCoarse.toFixed(2)}
                    {result.origin === "builtin" ? " · built-in list" : ""}
                  </small>
                </span>
                <span className="city-result-action">{actionLabel ?? "Use"}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

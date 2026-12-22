"use client";

import { PacmanLoader } from "react-spinners";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loading-box" role="status" aria-live="polite">
      <PacmanLoader color="#36d7b7" size={28} />
      <p>{label}</p>
    </div>
  );
}

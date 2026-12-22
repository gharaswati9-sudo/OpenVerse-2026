import { Diamond } from "@/components/states/Diamond";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loading-overlay" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-box">
        <Diamond aria-hidden="true" />
        <p>{label}</p>
      </div>
    </div>
  );
}

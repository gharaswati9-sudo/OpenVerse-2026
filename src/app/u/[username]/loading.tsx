import { LoadingState } from "@/components/states/LoadingState";

export default function Loading() {
  return (
    <main id="main-content" className="app-main">
      <LoadingState label="Loading profile…" />
    </main>
  );
}

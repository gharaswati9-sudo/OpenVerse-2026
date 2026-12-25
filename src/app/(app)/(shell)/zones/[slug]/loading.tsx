"use client";

import { ScaleLoader } from "react-spinners";

export default function ZoneLoading() {
  return (
    <div className="loading-overlay" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-box">
        <span className="loading-scale" aria-hidden="true">
          <ScaleLoader color="#36d7b7" height={38} width={5} radius={3} margin={4} />
        </span>
        <p>Loading Zone…</p>
      </div>
    </div>
  );
}

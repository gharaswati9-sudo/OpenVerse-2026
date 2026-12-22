import type { ComponentProps } from "react";

function Diamond({ className, ...props }: ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      role="status"
      aria-label="Loading"
      className={className ? `diamond-loader ${className}` : "diamond-loader"}
      {...props}
    >
      <rect className="diamond-pixel diamond-pixel-1" x="8" y="0" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-2" x="12" y="4" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-3" x="16" y="8" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-4" x="12" y="12" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-5" x="8" y="16" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-6" x="4" y="12" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-7" x="0" y="8" width="4" height="4" />
      <rect className="diamond-pixel diamond-pixel-8" x="4" y="4" width="4" height="4" />
    </svg>
  );
}

export { Diamond };

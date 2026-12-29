type Variant =
  | "cards"
  | "home"
  | "games"
  | "board"
  | "zones"
  | "radar"
  | "profile"
  | "inbox"
  | "form"
  | "detail"
  | "quests"
  | "table"
  | "article"
  | "landing"
  | "feed";

function Rows({ count = 3 }: { count?: number }) {
  return (
    <div className="sk-rows">
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-row" key={i}>
          <span className="sk-avatar" />
          <div>
            <span />
            <span />
          </div>
        </div>
      ))}
    </div>
  );
}

function Panel({ cover = false }: { cover?: boolean }) {
  return (
    <div className="sk-panel">
      {cover && <span className="sk-cover" />}
      <span className="sk-title" />
      <span />
      <span className="sk-short" />
      <span className="sk-button" />
    </div>
  );
}

function Content({ variant }: { variant: Variant }) {
  switch (variant) {
    case "board":
      return (
        <div className="sk-board">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      );
    case "form":
      return (
        <div className="sk-panel">
          {[0, 1, 2].map((i) => (
            <div className="sk-field" key={i}>
              <span className="sk-short" />
              <span className="sk-input" />
            </div>
          ))}
          <span className="sk-button" />
        </div>
      );
    case "home":
      return (
        <>
          <Panel />
          <div className="sk-split">
            <Rows />
            <Panel />
          </div>
        </>
      );
    case "profile":
      return (
        <>
          <div className="sk-row">
            <span className="sk-portrait" />
            <div>
              <span />
              <span />
            </div>
          </div>
          <div className="sk-split">
            <Panel />
            <Rows />
          </div>
        </>
      );
    case "inbox":
      return (
        <>
          <span className="sk-tabs" />
          <Rows count={6} />
        </>
      );
    case "table":
      return (
        <>
          <span className="sk-input" />
          <div className="sk-table">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i}>
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        </>
      );
    case "radar":
      return (
        <>
          <span className="sk-input" />
          <div className="sk-split">
            <span className="sk-map" />
            <Rows count={4} />
          </div>
        </>
      );
    case "detail":
      return (
        <div className="sk-split">
          <Panel cover />
          <Rows count={4} />
        </div>
      );
    case "landing":
      return (
        <div className="sk-split">
          <Panel />
          <span className="sk-map" />
        </div>
      );
    case "feed":
      return <Rows />;
    case "article":
      return (
        <div className="sk-panel">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <span key={i} className={i % 4 === 3 ? "sk-short" : undefined} />
          ))}
        </div>
      );
    case "quests":
      return (
        <>
          <span className="sk-tabs" />
          <Rows count={4} />
        </>
      );
    default:
      return (
        <>
          {variant === "zones" && <span className="sk-input" />}
          {variant === "games" && <span className="sk-tabs" />}
          <div className="sk-cards">
            {Array.from({ length: variant === "games" ? 4 : 3 }, (_, i) => (
              <Panel key={i} cover={variant !== "games"} />
            ))}
          </div>
        </>
      );
  }
}

export function LoadingState({
  label = "Loading",
  compact = false,
  variant = "cards",
}: {
  label?: string;
  compact?: boolean;
  variant?: Variant;
}) {
  return (
    <div
      className={`skeleton skeleton-${compact ? "compact" : variant}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <div aria-hidden="true" className="sk-stack">
        {variant !== "feed" && (
          <>
            <span className="sk-title" />
            <span className="sk-short" />
          </>
        )}
        {!compact && <Content variant={variant} />}
      </div>
    </div>
  );
}

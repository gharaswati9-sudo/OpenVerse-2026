import { MaterialIcon } from "@/components/layout/MaterialIcon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export type PlannedPhase = 2 | 3 | 4 | 5 | "after-5";

const PHASE_LABELS: Record<PlannedPhase, string> = {
  2: "Planned in Phase 2",
  3: "Planned in Phase 3",
  4: "Planned in Phase 4",
  5: "Planned in Phase 5",
  "after-5": "Planned after Phase 5",
};

interface PlannedCardProps {
  phase: PlannedPhase;
  title: string;
  description: string;
  detail?: string;
  icon?: string;
}

export function PlannedCard({ phase, title, description, detail }: PlannedCardProps) {
  return (
    <Card className="planned-card">
      <div className="planned-icon" aria-hidden="true">
        <MaterialIcon name="info" />
      </div>
      <Badge tone="sun">{PHASE_LABELS[phase]}</Badge>
      <h3 className="card-title">{title}</h3>
      <p>{description}</p>
      {detail ? <p className="field-hint">{detail}</p> : null}
    </Card>
  );
}

interface PhasePlaceholderProps {
  phase: PlannedPhase;
  title: string;
  description: string;
  cards: { icon?: string; title: string; description: string }[];
}

export function PhasePlaceholder({ phase, title, description, cards }: PhasePlaceholderProps) {
  return (
    <div className="phase-placeholder">
      <div className="page-head">
        <h1>{title}</h1>
        <p className="lead">{description}</p>
      </div>
      <div className="grid">
        {cards.map((card) => (
          <PlannedCard
            key={card.title}
            phase={phase}
            title={card.title}
            description={card.description}
            icon={card.icon}
          />
        ))}
      </div>
    </div>
  );
}

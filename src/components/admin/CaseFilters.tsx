import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  MODERATION_CASE_STATUSES,
  MODERATION_CASE_STATUS_LABELS,
  MODERATION_PRIORITIES,
  MODERATION_PRIORITY_LABELS,
  MODERATION_TARGET_LABELS,
  MODERATION_TARGET_TYPES,
} from "@/modules/moderation/policy";

interface CaseFiltersProps {
  actionPath: string;
  status?: string;
  priority?: string;
  targetType?: string;
  q?: string;
  defaultStatus?: string;
}

export function CaseFilters({
  actionPath,
  status,
  priority,
  targetType,
  q,
  defaultStatus,
}: CaseFiltersProps) {
  return (
    <form className="admin-filter-bar" method="GET" action={actionPath}>
      <div className="field">
        <Label htmlFor="case-filter-q">Search</Label>
        <Input
          id="case-filter-q"
          name="q"
          type="search"
          defaultValue={q ?? ""}
          placeholder="Target label, report details or case ID"
        />
      </div>
      <div className="field">
        <Label htmlFor="case-filter-status">Status</Label>
        <Select id="case-filter-status" name="status" defaultValue={status ?? defaultStatus ?? ""}>
          <option value="">All statuses</option>
          {MODERATION_CASE_STATUSES.map((item) => (
            <option key={item} value={item}>
              {MODERATION_CASE_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>
      <div className="field">
        <Label htmlFor="case-filter-priority">Priority</Label>
        <Select id="case-filter-priority" name="priority" defaultValue={priority ?? ""}>
          <option value="">Any priority</option>
          {MODERATION_PRIORITIES.map((item) => (
            <option key={item} value={item}>
              {MODERATION_PRIORITY_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>
      <div className="field">
        <Label htmlFor="case-filter-target">Target type</Label>
        <Select id="case-filter-target" name="targetType" defaultValue={targetType ?? ""}>
          <option value="">Any target</option>
          {MODERATION_TARGET_TYPES.map((item) => (
            <option key={item} value={item}>
              {MODERATION_TARGET_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>
      <div className="admin-filter-submit">
        <Button type="submit" variant="primary" size="sm">
          Apply filters
        </Button>
      </div>
    </form>
  );
}

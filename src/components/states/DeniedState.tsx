import { MaterialIcon } from "@/components/layout/MaterialIcon";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DeniedStateProps {
  title?: string;
  description?: string;
  action?: { href: string; label: string };
}

export function DeniedState({
  title = "You do not have access",
  description = "This area needs a different account or role.",
  action,
}: DeniedStateProps) {
  return (
    <div className="state-box state-denied" role="status">
      <span className="state-icon" aria-hidden="true">
        <MaterialIcon name="lock" />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? (
        <Link href={action.href} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

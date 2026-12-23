import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export function AdminNextLink({ href, nextCursor }: { href: string; nextCursor: string | null }) {
  if (!nextCursor) return null;
  return (
    <div className="admin-pagination">
      <Link href={href} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
        Next page →
      </Link>
    </div>
  );
}

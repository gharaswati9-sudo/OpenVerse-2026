import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: { href: string; label: string };
  mascot?: boolean;
}

export function EmptyState({ title, description, action, mascot = true }: EmptyStateProps) {
  return (
    <div className="state-box">
      {mascot ? (
        <Image
          src="/brand/mascot/zonbify-crew-400.png"
          alt=""
          width={150}
          height={150}
          className="state-mascot"
        />
      ) : null}
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? (
        <Link href={action.href} className={cn(buttonVariants({ variant: "primary", size: "sm" }))}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

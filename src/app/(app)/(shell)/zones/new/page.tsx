import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ZoneForm } from "@/components/zones/ZoneForm";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Create a Zone",
};

export default async function NewZonePage() {
  await requireOnboardedSession();
  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <h1>Create a Zone</h1>
          <p className="lead">
            Set a clear purpose, rules and safety guidance. You choose who can find the Zone and how
            people join.
          </p>
        </div>
        <Link href="/zones" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Zones
        </Link>
      </div>
      <Card>
        <ZoneForm />
      </Card>
    </div>
  );
}

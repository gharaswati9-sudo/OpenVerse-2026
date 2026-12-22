import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ZoneManage } from "@/components/zones/ZoneManage";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as zonesService from "@/modules/zones/service";

export const metadata: Metadata = {
  title: "Manage Zone",
};

interface ManageZonePageProps {
  params: Promise<{ slug: string }>;
}

export default async function ManageZonePage({ params }: ManageZonePageProps) {
  const { slug } = await params;
  const session = await requireOnboardedSession();
  const zone = await zonesService.getZoneManagement(session.userId, slug);
  if (!zone) notFound();

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <Link href={`/zones/${zone.slug}`} className="text-link">
            ← Back to {zone.name}
          </Link>
          <h1>Manage {zone.name}</h1>
          <p className="lead">
            {zone.archived
              ? "This Zone is archived. Restore it before accepting members or activities."
              : "Handle join requests, invite people, manage roles and keep the Zone safe."}
          </p>
        </div>
        <Link
          href={`/zones/${zone.slug}`}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          View public Zone page
        </Link>
      </div>
      <ZoneManage zone={zone} viewerId={session.userId} />
    </div>
  );
}

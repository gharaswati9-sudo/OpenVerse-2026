import type { Metadata } from "next";
import { ZonesDirectory } from "@/components/zones/ZonesDirectory";
import { requireOnboardedSession } from "@/lib/session";
import * as zonesService from "@/modules/zones/service";

export const metadata: Metadata = {
  title: "Zones",
};

export default async function ZonesPage() {
  const session = await requireOnboardedSession();
  const [mine, publicZones] = await Promise.all([
    zonesService.listMyZones(session.userId, null, 12),
    zonesService.listPublicZones(session.userId, { limit: 12 }),
  ]);

  return (
    <div className="community-layout">
      <div className="page-head">
        <h1>Zones</h1>
        <p className="lead">
          Zones are persistent communities with a clear purpose, rules and roles. Join a local or
          online Zone, or create one of your own.
        </p>
      </div>
      <ZonesDirectory
        initialMine={mine.items}
        initialMineCursor={mine.nextCursor}
        initialPublic={publicZones.items}
        initialPublicCursor={publicZones.nextCursor}
      />
    </div>
  );
}

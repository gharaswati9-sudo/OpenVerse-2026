import { ZoneNav } from "@/components/layout/ZoneNav";
import type { Metadata } from "next";
import { ZoneForm } from "@/components/zones/ZoneForm";
import { Card } from "@/components/ui/card";
import { requireOnboardedSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Create a Zone",
};

export default async function NewZonePage() {
  await requireOnboardedSession();
  return (
    <div className="community-layout">
      <ZoneNav />
      <div className="community-head">
        <div>
          <h1>Create a Zone</h1>
          <p className="lead">
            Set a clear purpose, rules and safety guidance. You choose who can find the Zone and how
            people join.
          </p>
        </div>
      </div>
      <Card>
        <ZoneForm />
      </Card>
    </div>
  );
}

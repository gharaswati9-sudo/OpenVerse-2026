import { PendingSubmit } from "@/components/ui/PendingSubmit";
import { redirect, notFound } from "next/navigation";
import { requireOnboardedSession } from "@/lib/session";
import { openDailyGame } from "@/modules/games/service";

export function RankedPlay({ slug }: { slug: string }) {
  async function open() {
    "use server";
    await requireOnboardedSession();
    const id = await openDailyGame(slug);
    if (!id) notFound();
    redirect("/games/events/" + id + "/play");
  }
  return (
    <form action={open}>
      <PendingSubmit variant="primary" size="sm">
        Play ranked
      </PendingSubmit>
    </form>
  );
}

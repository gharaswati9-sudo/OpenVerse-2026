import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const databaseOk = await pingDatabase(3000);
  return NextResponse.json(
    {
      data: {
        status: databaseOk ? "ok" : "degraded",
        checks: { database: databaseOk ? "ok" : "unavailable" },
        checkedAt: new Date().toISOString(),
      },
      nextCursor: null,
    },
    {
      status: databaseOk ? 200 : 503,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

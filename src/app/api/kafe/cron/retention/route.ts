import { NextResponse } from "next/server";
import { applyRetention } from "@/lib/kafe/queries";
import { withKafe } from "@/lib/kafe/server";

// Daily (vercel.json): debug/info kept 7 days, warnings and errors 30 days.
// A failing DELETE is captured by withKafe() at the "database" level, with its SQL.
export const GET = withKafe("api/kafe/cron/retention", async (req, _ctx, kafe) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const result = await applyRetention();
  await kafe.log("info", "Rétention appliquée", result);
  return NextResponse.json(result);
});

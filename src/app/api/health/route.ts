import { NextResponse } from "next/server";
import { getHealth } from "@/lib/kafe/queries";

export async function GET() {
  const health = await getHealth();
  return NextResponse.json(health, { status: health.database === "ok" ? 200 : 503 });
}

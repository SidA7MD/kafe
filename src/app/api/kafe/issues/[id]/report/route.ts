import { NextResponse, type NextRequest } from "next/server";
import { getIssueDetail } from "@/lib/kafe/queries";
import { buildReport } from "@/lib/kafe/report";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/kafe/issues/[id]/report">) {
  const { id } = await ctx.params;
  const detail = await getIssueDetail(id);
  if (!detail) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const md = buildReport(detail, req.nextUrl.origin);
  if (req.nextUrl.searchParams.get("format") === "json") return NextResponse.json({ markdown: md, issue: detail.issue });
  return new NextResponse(md, { headers: { "content-type": "text/markdown; charset=utf-8" } });
}

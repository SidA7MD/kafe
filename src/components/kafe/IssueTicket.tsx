import Link from "next/link";
import { Users } from "lucide-react";
import { SourceIcon } from "./SourceIcon";
import type { IssueRow } from "@/lib/kafe/queries";
import { ago, compact } from "@/lib/kafe/format";
import { RoastBadge, Sparkline, StatusPill } from "./RoastBadge";

const RAIL: Record<string, string> = {
  fatal: "bg-lvl-fatal",
  error: "bg-lvl-error",
  warn: "bg-lvl-warn",
  info: "bg-lvl-info",
  debug: "bg-muted",
};

/** One issue = one order ticket on the counter. */
export function IssueTicket({ issue, fresh }: { issue: IssueRow; fresh?: boolean }) {
  const [type, ...rest] = issue.errorType ? [issue.errorType, issue.title.slice(issue.errorType.length + 2)] : ["", issue.title];
  return (
    <Link
      href={`/kafe/issues/${issue.id}`}
      className={`group ticket relative grid grid-cols-[4px_1fr] overflow-hidden rounded-2xl border border-line bg-surface/90 transition-colors hover:border-caramel/50 hover:bg-surface-2/60 ${fresh ? "arrive" : ""}`}
    >
      <span className={`${RAIL[issue.level]} opacity-80`} aria-hidden />
      <div className="grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <RoastBadge level={issue.level} showRoast={false} />
            <StatusPill status={issue.status} />
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-caramel">
              <SourceIcon source={issue.source} />
              {issue.component}
            </span>
            {issue.regressedAt && issue.status === "new" && (
              <span className="rounded-full bg-lvl-fatal/15 px-2 py-0.5 text-[11px] text-lvl-fatal">régression</span>
            )}
          </div>
          <p className="truncate text-[15px] text-cream">
            {type && <span className="mr-1.5 font-mono text-sm text-lvl-error">{type}</span>}
            {rest.join("")}
          </p>
          <p className="mt-1 text-xs text-muted">
            Première fois {ago(issue.firstSeen)} · dernière {ago(issue.rangeLast)}
            {issue.firstRelease ? (
              <>
                {" "}· version <span className="font-mono">{issue.firstRelease}</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-5">
          <Sparkline values={issue.spark} level={issue.level} />
          <div className="w-16 text-right">
            <div className="font-display text-xl text-cream tabular-nums">{compact(issue.rangeCount)}</div>
            <div className="text-[11px] text-muted">occurrences</div>
          </div>
          <div className="w-14 text-right">
            <div className="flex items-center justify-end gap-1 font-display text-xl text-cream tabular-nums">
              <Users size={13} className="text-muted" />
              {issue.rangeUsers}
            </div>
            <div className="text-[11px] text-muted">clients</div>
          </div>
        </div>
      </div>
    </Link>
  );
}

import Link from "next/link";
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

/** One issue = one order ticket on the rail. */
export function IssueTicket({ issue, fresh }: { issue: IssueRow; fresh?: boolean }) {
  const [type, ...rest] = issue.errorType ? [issue.errorType, issue.title.slice(issue.errorType.length + 2)] : ["", issue.title];
  return (
    <Link
      href={`/kafe/issues/${issue.id}`}
      className={`group relative grid grid-cols-[3px_1fr] transition-colors hover:bg-surface-2/60 ${fresh ? "arrive" : ""}`}
    >
      <span className={`${RAIL[issue.level]} my-2.5 rounded-full opacity-80`} aria-hidden />
      <div className="grid min-w-0 items-center gap-x-5 gap-y-1.5 px-4 py-2.5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <p className="truncate text-sm text-cream">
            {type && <span className="mr-1.5 font-mono text-[13px] text-lvl-error">{type}</span>}
            {rest.join("")}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <RoastBadge level={issue.level} showRoast={false} />
            <span className="inline-flex items-center gap-1 text-caramel">
              <SourceIcon source={issue.source} />
              {issue.component}
            </span>
            <StatusPill status={issue.status} />
            {issue.regressedAt && issue.status === "new" && <span className="text-lvl-fatal">régression</span>}
            <span>
              vue {ago(issue.rangeLast)}
              {issue.firstRelease ? (
                <>
                  , depuis la version <span className="font-mono text-[11px]">{issue.firstRelease}</span>
                </>
              ) : null}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4 text-right">
          <Sparkline values={issue.spark} level={issue.level} />
          <div className="w-14">
            <div className="font-display text-base leading-tight text-cream tabular-nums">{compact(issue.rangeCount)}</div>
            <div className="text-[11px] text-muted">occurrences</div>
          </div>
          <div className="w-14">
            <div className="font-display text-base leading-tight text-cream tabular-nums">{issue.rangeUsers}</div>
            <div className="text-[11px] text-muted">visiteurs</div>
          </div>
        </div>
      </div>
    </Link>
  );
}

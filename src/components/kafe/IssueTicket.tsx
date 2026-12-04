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

/** Printed column headings of the order pad. */
export function OrderPadHeader() {
  return (
    <div className="hidden grid-cols-[3px_56px_1fr_150px_64px_80px] items-end gap-x-4 border-b-2 border-double border-caramel/50 px-0 pt-2.5 pb-1.5 text-xs text-caramel sm:grid">
      <span />
      <span className="text-right">Qté</span>
      <span>Commande</span>
      <span>Table</span>
      <span className="text-right">Visiteurs</span>
      <span className="pr-4 text-right">Tendance</span>
    </div>
  );
}

/** One issue = one line on the order pad: quantity written by hand, the order printed, the table it came from. */
export function IssueTicket({ issue, fresh }: { issue: IssueRow; fresh?: boolean }) {
  const [type, ...rest] = issue.errorType ? [issue.errorType, issue.title.slice(issue.errorType.length + 2)] : ["", issue.title];
  return (
    <Link
      href={`/kafe/issues/${issue.id}`}
      className={`group relative grid grid-cols-[3px_44px_1fr] items-center gap-x-3 py-2.5 pr-4 transition-colors hover:bg-surface-2/70 sm:grid-cols-[3px_56px_1fr_150px_64px_80px] sm:gap-x-4 ${fresh ? "arrive" : ""}`}
    >
      <span className={`${RAIL[issue.level]} h-full min-h-9 rounded-r-full opacity-80`} aria-hidden />
      <span className="text-right font-hand text-[26px] leading-none font-bold text-carbon tabular-nums">{compact(issue.rangeCount)}</span>
      <div className="min-w-0">
        <p className="truncate text-sm text-cream">
          {type && <span className="mr-1.5 font-mono text-[12.5px] text-lvl-error">{type}</span>}
          {rest.join("")}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <RoastBadge level={issue.level} showRoast={false} />
          <StatusPill status={issue.status} />
          {issue.regressedAt && issue.status === "new" && <span className="text-lvl-fatal">régression</span>}
          <span>
            vue {ago(issue.rangeLast)}
            {issue.firstRelease ? (
              <>
                , version <span className="font-mono text-[11px]">{issue.firstRelease}</span>
              </>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-1 font-hand text-[17px] leading-none text-carbon sm:hidden">
            <SourceIcon source={issue.source} />
            {issue.component}
          </span>
        </div>
      </div>
      <span className="hidden min-w-0 items-center gap-1.5 truncate font-hand text-[19px] leading-tight text-carbon sm:flex">
        <SourceIcon source={issue.source} size={12} />
        <span className="truncate">{issue.component}</span>
      </span>
      <span className="hidden text-right font-hand text-[22px] leading-none text-carbon tabular-nums sm:block">{issue.rangeUsers}</span>
      <span className="hidden justify-end sm:flex">
        <Sparkline values={issue.spark} level={issue.level} />
      </span>
    </Link>
  );
}

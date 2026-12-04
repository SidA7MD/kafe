import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { SourceIcon } from "@/components/kafe/SourceIcon";
import { Histogram } from "@/components/kafe/Histogram";
import { Breakdown, BreadcrumbTimeline, EventFacts, HintsPanel, OccurrenceList, RelatedLogs, StackTrace } from "@/components/kafe/Panels";
import { ReportPanel } from "@/components/kafe/ReportPanel";
import { RoastBadge } from "@/components/kafe/RoastBadge";
import { StatusPanel } from "@/components/kafe/StatusPanel";
import { Stamp } from "@/components/kafe/Stamp";
import { Tabs } from "@/components/kafe/Tabs";
import { ago, SOURCE_META, when } from "@/lib/kafe/format";
import { getIssueDetail } from "@/lib/kafe/queries";

export async function generateMetadata({ params }: PageProps<"/kafe/issues/[id]">): Promise<Metadata> {
  const { id } = await params;
  const d = await getIssueDetail(id);
  return { title: d ? d.issue.title.slice(0, 60) : "Commande introuvable" };
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] text-cream">{value}</dd>
    </div>
  );
}

export default async function IssuePage({ params, searchParams }: PageProps<"/kafe/issues/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const d = await getIssueDetail(id);
  if (!d) notFound();
  const { issue } = d;
  const event = d.events.find((e) => e.id === sp.event) ?? d.events[0];
  const message = issue.errorType ? issue.title.slice(issue.errorType.length + 2) : issue.title;

  return (
    <div className="space-y-5">
      <Link href="/kafe" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-cream">
        <ArrowLeft size={14} /> Retour au comptoir
      </Link>

      <header className="sheet ticket relative px-5 pt-4 pb-4">
        <Stamp status={issue.status} className="absolute top-4 right-5" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pr-32 text-xs">
          <RoastBadge level={issue.level} />
          <span className="inline-flex items-center gap-1 font-hand text-[19px] leading-none text-carbon">
            <SourceIcon source={issue.source} />
            {issue.component}
          </span>
          {issue.regressedAt && <span className="text-[11px] text-lvl-fatal">régression</span>}
        </div>
        <h1 className="mt-2 max-w-[75ch] text-[17px] leading-snug font-medium break-words text-cream sm:text-[19px]">
          {issue.errorType && <span className="mr-2 font-mono text-[15px] text-lvl-error sm:text-base">{issue.errorType}</span>}
          {message}
        </h1>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Occurrences" value={<span className="font-hand text-[26px] leading-none font-bold text-carbon tabular-nums">{issue.eventCount}</span>} />
          <Stat label="Visiteurs touchés" value={<span className="font-hand text-[26px] leading-none font-bold text-carbon tabular-nums">{issue.usersAffected}</span>} />
          <Stat label="Première fois" value={<span title={when(issue.firstSeen)}>{when(issue.firstSeen, { dateStyle: "short", timeStyle: "short" })}</span>} />
          <Stat label="Dernière fois" value={<span title={when(issue.lastSeen)}>{ago(issue.lastSeen)}</span>} />
          <Stat label="Apparue en version" value={<span className="font-mono">{issue.firstRelease ?? "—"}</span>} />
          <Stat label="Niveau" value={SOURCE_META[issue.source].label} />
        </dl>
      </header>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <HintsPanel hints={d.hints} />

          <section className="card px-5 pt-4 pb-5">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="h-section">Occurrence du {when(event.createdAt)}</h2>
              <span className="text-xs text-muted">Changer d&apos;occurrence : onglet « Occurrences »</span>
            </div>
            <Tabs
              tabs={[
                { id: "crumbs", label: "Fil d'actions", count: event.breadcrumbs?.length ?? 0, content: <BreadcrumbTimeline event={event} /> },
                { id: "stack", label: "Pile d'appels", count: event.stack?.length ?? 0, content: <StackTrace event={event} /> },
                { id: "related", label: "Logs liés", count: d.related.length, content: <RelatedLogs related={d.related} /> },
                { id: "context", label: "Contexte", content: <EventFacts event={event} /> },
                { id: "events", label: "Occurrences", count: d.events.length, content: <OccurrenceList events={d.events} current={event.id} issueId={issue.id} /> },
              ]}
            />
          </section>

          <section className="card px-5 pt-4 pb-3">
            <h2 className="h-section mb-2">Quand ça arrive</h2>
            <Suspense>
              <Histogram buckets={d.hourly} unit="hour" height={72} interactive={false} />
            </Suspense>
          </section>
        </div>

        <aside className="space-y-5">
          <StatusPanel
            id={issue.id}
            status={issue.status}
            notes={issue.notes}
            assignee={issue.assignee}
            ttd={issue.timeToDiagnosisS}
            temp={issue.diagnosedTempC}
          />
          <ReportPanel id={issue.id} title={issue.title} />
          <div className="card space-y-4 p-4">
            <h3 className="h-section">Qui est touché</h3>
            <Breakdown title="Navigateurs" rows={d.browsers} total={issue.eventCount} />
            <Breakdown title="Appareils" rows={d.devices} total={issue.eventCount} />
            <Breakdown title="Systèmes" rows={d.os} total={issue.eventCount} />
            <Breakdown title="Versions" rows={d.releases} total={issue.eventCount} />
          </div>
        </aside>
      </div>
    </div>
  );
}

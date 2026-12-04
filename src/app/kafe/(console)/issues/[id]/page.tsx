import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { SourceIcon } from "@/components/kafe/SourceIcon";
import { Histogram } from "@/components/kafe/Histogram";
import { Breakdown, BreadcrumbTimeline, EventFacts, HintsPanel, OccurrenceList, RelatedLogs, StackTrace } from "@/components/kafe/Panels";
import { ReportPanel } from "@/components/kafe/ReportPanel";
import { RoastBadge, StatusPill } from "@/components/kafe/RoastBadge";
import { StatusPanel } from "@/components/kafe/StatusPanel";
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
    <div>
      <p className="eyebrow">{label}</p>
      <p className="mt-1 text-sm text-cream">{value}</p>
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
    <div className="space-y-6">
      <Link href="/kafe" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-cream">
        <ArrowLeft size={15} /> Retour au comptoir
      </Link>

      <header className="card ticket p-6">
        <div className="flex flex-wrap items-center gap-2">
          <RoastBadge level={issue.level} />
          <StatusPill status={issue.status} />
          <span className="inline-flex items-center gap-1 rounded-full border border-caramel/40 px-2 py-0.5 font-mono text-[11px] text-caramel">
            <SourceIcon source={issue.source} />
            {issue.component}
          </span>
          {issue.regressedAt && <span className="rounded-full bg-lvl-fatal/15 px-2 py-0.5 text-[11px] text-lvl-fatal">régression</span>}
        </div>
        <h1 className="mt-3 font-display text-2xl leading-snug text-cream sm:text-3xl">
          {issue.errorType && <span className="mr-2 font-mono text-xl text-lvl-error sm:text-2xl">{issue.errorType}</span>}
          {message}
        </h1>
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Occurrences" value={<span className="font-display text-2xl">{issue.eventCount}</span>} />
          <Stat label="Visiteurs touchés" value={<span className="font-display text-2xl">{issue.usersAffected}</span>} />
          <Stat label="Première fois" value={<span title={when(issue.firstSeen)}>{when(issue.firstSeen, { dateStyle: "short", timeStyle: "short" })}</span>} />
          <Stat label="Dernière fois" value={<span title={when(issue.lastSeen)}>{ago(issue.lastSeen)}</span>} />
          <Stat label="Apparue en version" value={<span className="font-mono">{issue.firstRelease ?? "—"}</span>} />
          <Stat label="Niveau" value={SOURCE_META[issue.source].label} />
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <HintsPanel hints={d.hints} />

          <section className="card p-5">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg text-cream">Occurrence du {when(event.createdAt)}</h2>
              <span className="text-xs text-muted">choisissez une autre occurrence dans l&apos;onglet « Occurrences »</span>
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

          <section className="card p-5">
            <h2 className="mb-3 font-display text-lg text-cream">Quand ça arrive</h2>
            <Suspense>
              <Histogram buckets={d.hourly} unit="hour" height={90} interactive={false} />
            </Suspense>
          </section>
        </div>

        <aside className="space-y-6">
          <StatusPanel
            id={issue.id}
            status={issue.status}
            notes={issue.notes}
            assignee={issue.assignee}
            ttd={issue.timeToDiagnosisS}
            temp={issue.diagnosedTempC}
          />
          <ReportPanel id={issue.id} title={issue.title} />
          <div className="card space-y-5 p-5">
            <h3 className="font-display text-lg text-cream">Qui est touché</h3>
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

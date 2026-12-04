import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bomb,
  Compass,
  FileCode2,
  Globe,
  GitCommitHorizontal,
  Gauge,
  Monitor,
  MousePointerClick,
  Repeat,
  Server,
  Terminal,
  User,
  Zap,
} from "lucide-react";
import type { Breadcrumb, KafeEvent, StackFrame } from "@/db/schema";
import type { Hint } from "@/lib/kafe/hints";
import type { RelatedEvent } from "@/lib/kafe/queries";
import { clock, SOURCE_META, when } from "@/lib/kafe/format";
import { SourceIcon } from "./SourceIcon";
import { RoastBadge } from "./RoastBadge";

/* ------------------------------------------------------------------ Hints */

const HINT_ICON: Record<Hint["kind"], React.ReactNode> = {
  server: <Server size={16} />,
  fetch: <ArrowLeftRight size={16} />,
  release: <GitCommitHorizontal size={16} />,
  browser: <Globe size={16} />,
  device: <Monitor size={16} />,
  burst: <Zap size={16} />,
  regression: <Repeat size={16} />,
  slow: <Gauge size={16} />,
  users: <User size={16} />,
  input: <MousePointerClick size={16} />,
  deploy: <Bomb size={16} />,
};

export function HintsPanel({ hints }: { hints: Hint[] }) {
  if (!hints.length) {
    return (
      <div className="card p-5 text-sm text-muted">
        Pas de piste automatique : regardez le fil d&apos;actions et la pile d&apos;appels ci-dessous.
      </div>
    );
  }
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-2.5">
        <h2 className="h-section">Pistes de cause</h2>
        <span className="text-xs text-muted">déduites automatiquement des occurrences</span>
      </div>
      <ul className="divide-y divide-line">
        {hints.map((h, i) => (
          <li key={i} className="flex gap-3 px-5 py-2.5">
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5 ${
                h.strength === "forte" ? "bg-caramel/15 text-caramel" : "bg-surface-2 text-muted"
              }`}
            >
              {HINT_ICON[h.kind]}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-cream">
                {h.title}
                {h.strength === "forte" && <span className="ml-2 align-middle text-[11px] font-normal text-caramel">piste forte</span>}
              </p>
              {h.detail && <p className="mt-0.5 text-sm break-words text-muted">{h.detail}</p>}
              {h.href && (
                <Link href={h.href} className="mt-1 inline-block text-sm text-caramel underline-offset-4 hover:underline">
                  Ouvrir l&apos;erreur liée
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ Breadcrumbs */

const CRUMB_ICON: Record<Breadcrumb["type"], React.ReactNode> = {
  click: <MousePointerClick size={14} />,
  nav: <Compass size={14} />,
  fetch: <ArrowLeftRight size={14} />,
  console: <Terminal size={14} />,
  log: <AlertTriangle size={14} />,
  input: <MousePointerClick size={14} />,
};

export function BreadcrumbTimeline({ event }: { event: KafeEvent }) {
  const crumbs = (event.breadcrumbs ?? []).filter((c) => !(c.type === "log" && c.message.endsWith(event.message)));
  if (!crumbs.length) {
    return (
      <p className="text-sm text-muted">
        Pas de fil d&apos;actions pour cette occurrence ({event.source === "client" ? "aucune action enregistrée" : "erreur côté serveur : voir les logs liés"}).
      </p>
    );
  }
  const t0 = Date.parse(crumbs[0].t);
  return (
    <ol className="relative ml-3 border-l border-line">
      {crumbs.map((c, i) => {
        const bad = c.level === "error" || c.level === "fatal";
        const warn = c.level === "warn";
        return (
          <li key={i} className="relative pb-3 pl-5">
            <span
              className={`absolute -left-[11px] flex h-[22px] w-[22px] items-center justify-center rounded-full border [&_svg]:h-3 [&_svg]:w-3 ${
                bad ? "border-lvl-error/60 bg-lvl-error/15 text-lvl-error" : warn ? "border-lvl-warn/60 bg-lvl-warn/15 text-lvl-warn" : "border-line bg-surface text-muted"
              }`}
            >
              {CRUMB_ICON[c.type]}
            </span>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-[11px] text-muted tabular-nums">{clock(c.t)}</span>
              <span className="font-mono text-[11px] text-muted/70">+{((Date.parse(c.t) - t0) / 1000).toFixed(1)} s</span>
              <span className={`text-[13px] ${bad ? "text-lvl-error" : "text-cream"}`}>{c.message}</span>
              {typeof c.data?.composant === "string" && <span className="font-mono text-[11px] text-caramel">{c.data.composant}</span>}
            </div>
          </li>
        );
      })}
      <li className="relative pl-5">
        <span className="absolute -left-[11px] flex h-[22px] w-[22px] items-center justify-center rounded-full border border-lvl-fatal/70 bg-lvl-fatal/20 text-lvl-fatal">
          <Bomb size={12} />
        </span>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-mono text-[11px] text-muted tabular-nums">{clock(event.createdAt)}</span>
          <span className="text-[13px] font-medium text-lvl-fatal">
            {event.errorType ? `${event.errorType} : ` : ""}
            {event.message}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">Le plantage. Ce qui précède est ce que l&apos;utilisateur a fait juste avant.</p>
      </li>
    </ol>
  );
}

/* ------------------------------------------------------------------ Stack */

function Frame({ f }: { f: StackFrame }) {
  return (
    <div className={`grid grid-cols-[1fr_auto] gap-3 px-4 py-2 font-mono text-[12.5px] ${f.inApp ? "bg-caramel/[0.06]" : ""}`}>
      <span className="min-w-0 truncate">
        <span className={f.inApp ? "text-cream" : "text-muted"}>{f.fn}</span>
        <span className="text-muted/70"> · {f.file}</span>
      </span>
      <span className="text-muted tabular-nums">
        {f.line ?? "?"}:{f.col ?? "?"}
      </span>
    </div>
  );
}

export function StackTrace({ event }: { event: KafeEvent }) {
  const frames = event.stack ?? [];
  if (!frames.length) return <p className="text-sm text-muted">Pas de pile d&apos;appels pour cette occurrence (log ou avertissement).</p>;
  const app = frames.filter((f) => f.inApp);
  const lib = frames.filter((f) => !f.inApp);
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-lvl-error/40 bg-lvl-error/10 px-4 py-3 font-mono text-sm text-cream">
        <span className="text-lvl-error">{event.errorType ?? "Error"}</span> : {event.message}
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="flex items-center gap-2 border-b border-line bg-surface-2/50 px-4 py-2 text-xs text-muted">
          <FileCode2 size={13} /> Code de l&apos;application ({app.length}) · la première ligne est le point de rupture
        </div>
        <div className="divide-y divide-line">
          {app.map((f, i) => (
            <Frame key={i} f={f} />
          ))}
        </div>
        {lib.length > 0 && (
          <details className="border-t border-line">
            <summary className="cursor-pointer px-4 py-2 text-xs text-muted hover:text-cream">{lib.length} ligne(s) de bibliothèques (Next.js, React…)</summary>
            <div className="divide-y divide-line">
              {lib.map((f, i) => (
                <Frame key={i} f={f} />
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Related logs */

export function RelatedLogs({ related }: { related: RelatedEvent[] }) {
  if (!related.length) {
    return <p className="text-sm text-muted">Aucun autre log ne partage l&apos;identifiant de requête de ces occurrences.</p>;
  }
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <p className="border-b border-line bg-surface-2/50 px-4 py-2 text-xs text-muted">
        Même identifiant de requête : le clic côté navigateur et ce qui s&apos;est passé côté serveur, réunis.
      </p>
      <div className="divide-y divide-line">
        {related.map((e) => (
          <div key={e.id} className="grid grid-cols-[auto_auto_1fr] items-center gap-3 px-4 py-2.5 text-sm md:grid-cols-[90px_auto_150px_1fr_auto]">
            <span className="font-mono text-[11px] text-muted tabular-nums">{clock(e.createdAt)}</span>
            <RoastBadge level={e.level} showRoast={false} />
            <span className="hidden items-center gap-1 font-mono text-[11px] text-caramel md:flex">
              <SourceIcon source={e.source} /> {e.component}
            </span>
            <span className="min-w-0 truncate text-cream">
              {e.errorType ? <span className="mr-1 font-mono text-lvl-error">{e.errorType}</span> : null}
              {e.message}
              {e.durationMs ? <span className="ml-2 font-mono text-xs text-muted">{e.durationMs} ms</span> : null}
            </span>
            {e.issueId ? (
              <Link href={`/kafe/issues/${e.issueId}`} className="hidden text-xs text-caramel hover:underline md:block">
                ouvrir
              </Link>
            ) : (
              <span className="hidden md:block" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Context */

export function Breakdown({ title, rows, total }: { title: string; rows: { label: string; n: number }[]; total: number }) {
  return (
    <div>
      <p className="eyebrow mb-2">{title}</p>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="text-sm">
            <div className="flex justify-between gap-2">
              <span className="truncate text-cream">{r.label}</span>
              <span className="font-mono text-xs text-muted">{Math.round((r.n / Math.max(1, total)) * 100)} %</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-caramel/80" style={{ width: `${(r.n / Math.max(1, total)) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventFacts({ event }: { event: KafeEvent }) {
  const facts: [string, string | number | null | undefined][] = [
    ["Date", when(event.createdAt)],
    ["Niveau", SOURCE_META[event.source].short],
    ["URL", event.url],
    ["Route", event.method ? `${event.method} ${event.route ?? ""}` : event.route],
    ["Code HTTP", event.statusCode],
    ["Durée", event.durationMs ? `${event.durationMs} ms` : null],
    ["Requête", event.requestId],
    ["Session", event.sessionId],
    ["Utilisateur (haché)", event.userHash],
    ["Version", event.release],
    ["Environnement", event.environment],
    ["Navigateur", event.browser],
    ["Système", event.os],
    ["Appareil", event.device],
    ["Code incident", typeof event.context?.ref === "string" ? event.context.ref : null],
  ];
  const ctx = { ...(event.context ?? {}) };
  delete ctx.ref;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1.5 text-sm">
        {facts
          .filter(([, v]) => v !== null && v !== undefined && v !== "")
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 font-mono text-[12.5px] break-all text-cream">{String(v)}</dd>
            </div>
          ))}
      </dl>
      {Object.keys(ctx).length > 0 && (
        <div>
          <p className="eyebrow mb-2">Contexte (secrets filtrés)</p>
          <pre className="max-h-80 overflow-auto rounded-xl border border-line bg-bg/60 p-3 font-mono text-[12px] text-cream">{JSON.stringify(ctx, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}

export function OccurrenceList({ events, current, issueId }: { events: KafeEvent[]; current: string; issueId: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="divide-y divide-line">
        {events.map((e) => (
          <Link
            key={e.id}
            href={`/kafe/issues/${issueId}?event=${e.id}`}
            scroll={false}
            className={`grid grid-cols-[150px_1fr_auto] items-center gap-3 px-4 py-2 text-sm transition-colors hover:bg-surface-2/60 ${
              e.id === current ? "bg-caramel/10" : ""
            }`}
          >
            <span className="font-mono text-[11px] text-muted tabular-nums">{when(e.createdAt, { dateStyle: "short", timeStyle: "medium" })}</span>
            <span className="truncate text-muted">
              {e.browser ?? e.route ?? "—"} {e.os ? `· ${e.os}` : ""} {e.userHash ? `· ${e.userHash.slice(0, 6)}` : ""}
            </span>
            <span className="font-mono text-[11px] text-muted">{e.release ?? ""}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

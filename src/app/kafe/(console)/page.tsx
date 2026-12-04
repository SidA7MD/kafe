import type { Metadata } from "next";
import { Suspense } from "react";
import { Coffee, Flame, Timer, Users } from "lucide-react";
import { FilterBar } from "@/components/kafe/FilterBar";
import { Histogram } from "@/components/kafe/Histogram";
import { IssueTicket } from "@/components/kafe/IssueTicket";
import { duration, nowMs, when } from "@/lib/kafe/format";
import { filtersFromParams, getComponents, getHistogram, getKpis, listIssues } from "@/lib/kafe/queries";

export const metadata: Metadata = { title: "Le Comptoir" };

function Kpi({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-muted">
        {icon}
        <span className="eyebrow">{label}</span>
      </div>
      <div className={`mt-2 font-display text-3xl tabular-nums ${tone ?? "text-cream"}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export default async function Comptoir({ searchParams }: PageProps<"/kafe">) {
  const sp = await searchParams;
  const f = filtersFromParams(sp);
  const [kpis, issues, histo, components] = await Promise.all([getKpis(), listIssues(f), getHistogram(f), getComponents()]);
  const label = typeof sp.label === "string" ? sp.label : "48 dernières heures";
  const freshCutoff = nowMs() - 2 * 60_000;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Le Comptoir · {when(new Date(), { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-cream sm:text-5xl">Que s&apos;est-il passé ?</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Les erreurs sont regroupées en <span className="text-cream">commandes</span> : une commande = un problème, quel que soit le nombre de visiteurs touchés.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Flame size={15} />} label="Erreurs 24 h" value={String(kpis.errors24h)} tone={kpis.errors24h ? "text-lvl-error" : "text-cream"} hint="error + fatal" />
        <Kpi icon={<Coffee size={15} />} label="Commandes à traiter" value={String(kpis.openIssues)} hint="nouvelles ou en cours" />
        <Kpi icon={<Users size={15} />} label="Visiteurs touchés 24 h" value={String(kpis.users24h)} hint="identifiants hachés" />
        <Kpi
          icon={<Timer size={15} />}
          label="Temps moyen de diagnostic"
          value={duration(kpis.mttdS)}
          hint={kpis.served ? `${kpis.servedHot}/${kpis.served} servis chauds (≥ 60 °C)` : "aucun diagnostic encore"}
          tone="text-caramel"
        />
      </section>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl text-cream">Le fil de la journée</h2>
          <span className="text-xs text-muted">
            {label} · {when(f.from, { dateStyle: "short", timeStyle: "short" })} → {when(f.to, { dateStyle: "short", timeStyle: "short" })}
          </span>
        </div>
        <Suspense>
          <Histogram buckets={histo.buckets} unit={histo.unit} />
        </Suspense>
      </section>

      <section className="space-y-3">
        <Suspense>
          <FilterBar components={components} />
        </Suspense>
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl text-cream">
            Commandes <span className="text-muted">({issues.length})</span>
          </h2>
          <span className="text-xs text-muted">Triées par impact : occurrences × clients × gravité</span>
        </div>
        {issues.length ? (
          <div className="grid gap-2.5">
            {issues.map((i) => (
              <IssueTicket key={i.id} issue={i} fresh={i.rangeLast.getTime() > freshCutoff} />
            ))}
          </div>
        ) : (
          <div className="card flex flex-col items-center gap-2 p-12 text-center">
            <Coffee className="text-caramel" />
            <p className="font-display text-xl text-cream">Comptoir propre.</p>
            <p className="text-sm text-muted">Aucune erreur ne correspond. Élargissez la période ou effacez les filtres.</p>
          </div>
        )}
      </section>
    </div>
  );
}

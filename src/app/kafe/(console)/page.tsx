import type { Metadata } from "next";
import { Suspense } from "react";
import { Coffee, Flame, Timer, Users } from "lucide-react";
import { FilterBar } from "@/components/kafe/FilterBar";
import { Histogram } from "@/components/kafe/Histogram";
import { IssueTicket, OrderPadHeader } from "@/components/kafe/IssueTicket";
import { duration, nowMs, when } from "@/lib/kafe/format";
import { filtersFromParams, getComponents, getHistogram, getKpis, listIssues } from "@/lib/kafe/queries";

export const metadata: Metadata = { title: "Le Comptoir" };

/** One cell of the indicator strip. */
function Kpi({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className={`mt-1 font-display text-[22px] leading-tight tabular-nums ${tone ?? "text-cream"}`}>{value}</div>
      {hint && <div className="truncate text-[11px] text-muted">{hint}</div>}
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
    <div className="space-y-5">
      <section className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="h-page">Que s&apos;est-il passé ?</h1>
        <p className="text-[13px] text-muted first-letter:uppercase">{when(new Date(), { weekday: "long", day: "numeric", month: "long" })}</p>
        <div className="basis-full">
          <p className="max-w-2xl text-[13px] text-muted">
            Une commande regroupe toutes les occurrences d&apos;un même problème, quel que soit le nombre de visiteurs touchés.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        <Kpi icon={<Flame size={13} />} label="Erreurs sur 24 h" value={String(kpis.errors24h)} tone={kpis.errors24h ? "text-lvl-error" : "text-cream"} hint="niveaux error et fatal" />
        <Kpi icon={<Coffee size={13} />} label="Commandes à traiter" value={String(kpis.openIssues)} hint="nouvelles ou en cours" />
        <Kpi icon={<Users size={13} />} label="Visiteurs touchés sur 24 h" value={String(kpis.users24h)} hint="identifiants hachés" />
        <Kpi
          icon={<Timer size={13} />}
          label="Temps moyen de diagnostic"
          value={duration(kpis.mttdS)}
          hint={kpis.served ? `${kpis.servedHot}/${kpis.served} servis chauds (≥ 60 °C)` : "aucun diagnostic encore"}
          tone="text-caramel"
        />
      </section>

      <section className="card px-4 pt-3 pb-2">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h-section">Le fil de la journée</h2>
          <span className="text-xs text-muted">
            {label}, du {when(f.from, { dateStyle: "short", timeStyle: "short" })} au {when(f.to, { dateStyle: "short", timeStyle: "short" })}
          </span>
        </div>
        <Suspense>
          <Histogram buckets={histo.buckets} unit={histo.unit} height={84} />
        </Suspense>
      </section>

      <section className="space-y-3">
        <Suspense>
          <FilterBar components={components} />
        </Suspense>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h-section">
            Commandes <span className="text-muted tabular-nums">{issues.length}</span>
          </h2>
          <span className="text-xs text-muted">Les plus graves en haut : occurrences, visiteurs et niveau</span>
        </div>
        {issues.length ? (
          <div className="sheet ticket rail overflow-hidden">
            <OrderPadHeader />
            {issues.map((i) => (
              <IssueTicket key={i.id} issue={i} fresh={i.rangeLast.getTime() > freshCutoff} />
            ))}
          </div>
        ) : (
          <div className="sheet ticket flex flex-col items-center gap-2 px-6 py-10 text-center">
            <span className="stamp text-lvl-info">Rien à servir</span>
            <p className="mt-2 h-section">Aucune commande sur cette période.</p>
            <p className="max-w-md text-[13px] text-muted">
              Les erreurs du musée s&apos;inscrivent ici dès qu&apos;un visiteur en rencontre une. Pour essayer : Salle des machines, « Tester la chaîne ».
            </p>
            <p className="text-[13px] text-muted">Vous cherchiez une erreur précise ? Élargissez la période ou effacez les filtres.</p>
          </div>
        )}
      </section>
    </div>
  );
}

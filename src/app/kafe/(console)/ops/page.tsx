import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BellRing, Database, ShieldCheck, Trash2 } from "lucide-react";
import { ago, duration, when } from "@/lib/kafe/format";
import { getHealth, getKpis } from "@/lib/kafe/queries";
import { SelfTest } from "@/components/kafe/SelfTest";

export const metadata: Metadata = { title: "Salle des machines" };

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-caramel/15 text-caramel">{icon}</span>
        <h2 className="font-display text-lg text-cream">{title}</h2>
      </div>
      <div className="text-sm text-muted">{children}</div>
    </div>
  );
}

const RUNBOOK = [
  {
    t: "« Ça a planté hier »",
    d: "Ctrl+K, tapez la phrase telle quelle (« hier après-midi », « hier vers 14h »). Ouvrez la commande en tête : elle est triée par impact.",
  },
  {
    t: "Lire une commande",
    d: "Commencez par les pistes de cause, puis le fil d'actions (ce que le visiteur a fait dans le musée), puis les logs liés (même requête), et enfin la pile d'appels.",
  },
  {
    t: "Un visiteur donne un code K-XXXXX",
    d: "Collez le code dans Ctrl+K : il retrouve l'occurrence exacte, avec son navigateur et ses actions.",
  },
  {
    t: "Transmettre aux devs",
    d: "Marquez « Diagnostiqué », renseignez « Transmis à », puis Bon de commande → Copier ou Créer l'issue GitHub.",
  },
  {
    t: "Erreur fatale ou pic",
    d: "Une alerte part sur Discord (nouvelle fatale, ou 20 occurrences en 5 min). Si une version du musée vient d'être déployée, revenir à la précédente dans Vercel → Deployments → Promote.",
  },
];

export default async function Ops() {
  const [h, k] = await Promise.all([getHealth(), getKpis()]);
  const ok = h.database === "ok";
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Exploitation</p>
        <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-cream">Salle des machines</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">L&apos;état de Kafé lui-même, ses règles de conservation et le mode d&apos;emploi pour l&apos;équipe d&apos;astreinte.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card icon={<Activity size={16} />} title="Santé">
          <p className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-lvl-info" : "bg-lvl-fatal"}`} />
            <span className="text-cream">{ok ? "Opérationnel" : "Base injoignable"}</span>
          </p>
          {"dbLatencyMs" in h && <p className="mt-1">Base : {h.dbLatencyMs} ms</p>}
          {"lastEventAt" in h && <p>Dernier événement : {h.lastEventAt ? ago(h.lastEventAt) : "aucun"}</p>}
          <p>
            Version <span className="font-mono text-cream">{h.release}</span>
          </p>
          <Link href="/api/health" className="mt-2 inline-block text-caramel hover:underline">
            /api/health →
          </Link>
        </Card>
        <Card icon={<Database size={16} />} title="Volume">
          {"totalEvents" in h ? (
            <>
              <p>
                <span className="font-display text-2xl text-cream">{h.totalEvents}</span> événements
              </p>
              <p>
                <span className="font-display text-2xl text-cream">{h.totalIssues}</span> commandes (problèmes distincts)
              </p>
            </>
          ) : (
            <p>—</p>
          )}
        </Card>
        <Card icon={<BellRing size={16} />} title="Alertes">
          <p>
            Canal : <span className="text-cream">{"alerting" in h ? h.alerting : "—"}</span>
          </p>
          <p>Nouvelle erreur fatale → alerte immédiate.</p>
          <p>20 occurrences en 5 min → alerte de pic.</p>
        </Card>
        <Card icon={<Trash2 size={16} />} title="Conservation">
          <p>Logs debug / info : 7 jours.</p>
          <p>Avertissements et erreurs : 30 jours.</p>
          <p>Purge quotidienne (cron Vercel, 4 h).</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="card p-6">
          <h2 className="font-display text-2xl text-cream">Runbook d&apos;astreinte</h2>
          <ol className="mt-4 space-y-4">
            {RUNBOOK.map((r, i) => (
              <li key={r.t} className="grid grid-cols-[32px_1fr] gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line font-display text-caramel">{i + 1}</span>
                <div>
                  <p className="text-cream">{r.t}</p>
                  <p className="text-sm text-muted">{r.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-4">
          <SelfTest museumUrl={process.env.NEXT_PUBLIC_MUSEUM_URL} />
          <Card icon={<ShieldCheck size={16} />} title="Données personnelles">
            <ul className="list-disc space-y-1 pl-4">
              <li>Mots de passe, jetons, cookies, cartes : remplacés par « [filtré] » avant stockage.</li>
              <li>E-mails masqués (j***@domaine.fr).</li>
              <li>Utilisateurs identifiés par un hachage salé, jamais en clair.</li>
              <li>Pas d&apos;adresse IP stockée.</li>
            </ul>
          </Card>
          <div className="card p-5">
            <p className="eyebrow">Diagnostic</p>
            <p className="mt-2 font-display text-3xl text-caramel">{duration(k.mttdS)}</p>
            <p className="text-sm text-muted">
              temps moyen entre l&apos;ouverture de la console et le diagnostic ({k.servedHot}/{k.served} servis chauds)
            </p>
            <p className="mt-3 text-xs text-muted">Vérifié {when(h.checkedAt, { timeStyle: "medium" })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

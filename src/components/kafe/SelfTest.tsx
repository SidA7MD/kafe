"use client";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Database, FlaskConical, Globe, Server } from "lucide-react";

const TESTS = [
  { kind: "sql", label: "Requête SQL en erreur", detail: "table inexistante (42P01)", icon: <Database size={14} /> },
  { kind: "contrainte", label: "Échec base de données", detail: "doublon sur une clé unique (23505)", icon: <Database size={14} /> },
  { kind: "serveur", label: "Erreur d'exécution API", detail: "TypeError dans une route", icon: <Server size={14} /> },
  { kind: "lent", label: "Requête lente", detail: "2,6 s, au-delà du seuil de 2 s", icon: <Server size={14} /> },
] as const;

/** Triggers a real error at each level, then links to it in the console. */
export function SelfTest({ museumUrl }: { museumUrl?: string }) {
  const [busy, setBusy] = useState<string | null>(null);

  async function run(kind: string, label: string) {
    setBusy(kind);
    try {
      const res = await fetch(`/api/kafe/selftest?kind=${kind}`, { method: "POST" });
      const requestId = res.headers.get("x-kafe-request-id") ?? "";
      toast(`${label} : HTTP ${res.status}`, {
        description: requestId ? `Requête ${requestId}` : undefined,
        action: requestId
          ? { label: "Voir", onClick: () => (location.href = `/kafe?q=${requestId}&status=all&from=${new Date(Date.now() - 3600_000).toISOString()}`) }
          : undefined,
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card p-5" data-kafe-component="Tester la chaîne">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-caramel/15 text-caramel">
          <FlaskConical size={16} />
        </span>
        <h2 className="font-display text-lg text-cream">Tester la chaîne</h2>
      </div>
      <p className="text-sm text-muted">Provoque une vraie erreur à chaque niveau. Elle apparaît au Comptoir en quelques secondes.</p>
      <ul className="mt-3 space-y-2">
        {TESTS.map((t) => (
          <li key={t.kind}>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => run(t.kind, t.label)}
              className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2 text-left text-sm transition-colors hover:border-caramel/60 disabled:opacity-50"
            >
              <span className="text-caramel">{t.icon}</span>
              <span className="min-w-0">
                <span className="block text-cream">{busy === t.kind ? "En cours…" : t.label}</span>
                <span className="block text-xs text-muted">{t.detail}</span>
              </span>
            </button>
          </li>
        ))}
        <li>
          <Link
            href="/demo/crash"
            target="_blank"
            className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm transition-colors hover:border-caramel/60"
          >
            <span className="text-caramel">
              <Server size={14} />
            </span>
            <span>
              <span className="block text-cream">Plantage d&apos;un Server Component</span>
              <span className="block text-xs text-muted">capturé par instrumentation.ts</span>
            </span>
          </Link>
        </li>
        {museumUrl && (
          <li>
            <a
              href={`${museumUrl.replace(/\/$/, "")}/?kafe=test`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm transition-colors hover:border-caramel/60"
            >
              <span className="text-caramel">
                <Globe size={14} />
              </span>
              <span>
                <span className="block text-cream">Erreur navigateur dans le musée</span>
                <span className="block text-xs text-muted">ouvre MUSEUM 2046 avec ?kafe=test</span>
              </span>
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}

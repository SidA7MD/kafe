"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

const PRESETS = [
  { label: "1 h", ms: 3600_000 },
  { label: "24 h", ms: 86_400_000 },
  { label: "48 h", ms: 2 * 86_400_000 },
  { label: "7 j", ms: 7 * 86_400_000 },
  { label: "30 j", ms: 30 * 86_400_000 },
];
const LEVELS = [
  ["", "Tous niveaux"],
  ["fatal", "Brûlé (fatal)"],
  ["error", "Serré (error)"],
  ["warn", "Café (warn)"],
] as const;
const STATUS = [
  ["open", "Ouvertes"],
  ["all", "Toutes"],
  ["new", "Nouvelles"],
  ["diagnosed", "Diagnostiquées"],
  ["resolved", "Résolues"],
  ["ignored", "Ignorées"],
] as const;

/** Every filter lives in the URL: a filtered view is a link you can send to the devs. */
export function FilterBar({ components }: { components: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();

  function set(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    router.push(`${path}?${next.toString()}`);
  }

  const status = params.get("status") ?? "open";
  const level = params.get("level") ?? "";
  const q = params.get("q");
  const label = params.get("label");
  const hasWindow = params.has("from");

  return (
    <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&>*]:shrink-0">
      <div className="flex items-center gap-1 rounded-full border border-line bg-surface-2/40 p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="rounded-full px-2.5 py-1 text-xs text-muted transition-colors hover:text-cream"
            onClick={() => {
              const to = new Date();
              set({ from: new Date(to.getTime() - p.ms).toISOString(), to: null, label: `${p.label} dernières` });
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {label && hasWindow && (
        <span className="chip chip-on">
          {label}
          <button type="button" aria-label="Retirer la période" onClick={() => set({ from: null, to: null, label: null })}>
            <X size={12} />
          </button>
        </span>
      )}
      {q && (
        <span className="chip chip-on">
          « {q} »
          <button type="button" aria-label="Retirer la recherche" onClick={() => set({ q: null })}>
            <X size={12} />
          </button>
        </span>
      )}
      {params.get("component") && (
        <span className="chip chip-on">
          table : {params.get("component")}
          <button type="button" aria-label="Retirer le composant" onClick={() => set({ component: null })}>
            <X size={12} />
          </button>
        </span>
      )}

      <span className="mx-1 hidden h-4 w-px bg-line sm:block" />

      {LEVELS.map(([v, l]) => (
        <button key={v} type="button" className={`chip ${level === v ? "chip-on" : ""}`} onClick={() => set({ level: v || null })}>
          {l}
        </button>
      ))}

      <span className="mx-1 hidden h-4 w-px bg-line sm:block" />

      <select
        aria-label="Statut"
        className="chip appearance-none bg-surface-2/60 pr-3"
        value={status}
        onChange={(e) => set({ status: e.target.value === "open" ? null : e.target.value })}
      >
        {STATUS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <select
        aria-label="Composant"
        className="chip appearance-none bg-surface-2/60 pr-3"
        value={params.get("component") ?? ""}
        onChange={(e) => set({ component: e.target.value || null })}
      >
        <option value="">Toutes les tables</option>
        {components.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <select
        aria-label="Tri"
        className="chip appearance-none bg-surface-2/60 pr-3"
        value={params.get("sort") ?? "impact"}
        onChange={(e) => set({ sort: e.target.value === "impact" ? null : e.target.value })}
      >
        <option value="impact">Tri : impact</option>
        <option value="recent">Tri : plus récentes</option>
        <option value="count">Tri : occurrences</option>
      </select>

      {(q || hasWindow || level || params.get("component") || params.has("status")) && (
        <button type="button" className="ml-auto text-xs text-muted underline-offset-4 hover:text-cream hover:underline" onClick={() => router.push(path)}>
          Tout effacer
        </button>
      )}
    </div>
  );
}

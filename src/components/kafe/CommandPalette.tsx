"use client";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CalendarSearch, Coffee, Layers, Search, ServerCog, Ticket, Zap } from "lucide-react";
import { parseFrenchQuery } from "@/lib/kafe/dates";

type IssueLite = { id: string; title: string; component: string };

const EXAMPLES = ["ça a planté hier après-midi", "inspecteur hier vers 14h", "il y a 2 heures", "safari ce matin", "fatal cette semaine"];

const MUSEUM_URL = process.env.NEXT_PUBLIC_MUSEUM_URL;

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);

/** Ctrl+K: one box for everything. Understands "hier après-midi", incident codes and request IDs. */
export function CommandPalette({ components, issues }: { components: string[]; issues: IssueLite[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const parsed = useMemo(() => (value.trim() ? parseFrenchQuery(value) : null), [value]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("kafe:search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("kafe:search", onOpen);
    };
  }, []);

  function go(href: string) {
    setOpen(false);
    setValue("");
    router.push(href);
  }

  function search(text = value) {
    const p = parseFrenchQuery(text);
    const qs = new URLSearchParams();
    if (p.q) qs.set("q", p.q);
    if (p.from) qs.set("from", p.from.toISOString());
    if (p.to) qs.set("to", p.to.toISOString());
    if (p.label) qs.set("label", p.label);
    qs.set("status", "all");
    go(`/kafe?${qs.toString()}`);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
      <Command
        label="Chercher une erreur"
        className="card w-full max-w-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        shouldFilter
        loop
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-caramel" />
          <Command.Input
            autoFocus
            value={value}
            onValueChange={setValue}
            placeholder="« ça a planté hier », un code K-XXXXX, un composant…"
            className="h-14 w-full bg-transparent text-base text-cream outline-none placeholder:text-muted/70"
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
          />
          <span className="kbd">Échap</span>
        </div>

        {parsed && (parsed.label || parsed.q) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/40 px-4 py-2.5 text-xs text-muted">
            <span className="eyebrow">Compris</span>
            {parsed.q && <span className="chip chip-on">mots : {parsed.q}</span>}
            {parsed.label && parsed.from && parsed.to && (
              <span className="chip chip-on">
                <CalendarSearch size={12} /> {parsed.label} · {fmt(parsed.from)} → {fmt(parsed.to)}
              </span>
            )}
          </div>
        )}

        <Command.List className="max-h-[52vh] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-muted">Appuyez sur Entrée pour lancer la recherche.</Command.Empty>

          {value.trim() && (
            <Command.Group heading="Rechercher">
              <Command.Item value={`__search ${value}`} onSelect={() => search()} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-cream">
                <Search size={15} className="text-caramel" />
                Chercher « {value} » dans les logs
                <span className="kbd ml-auto">Entrée</span>
              </Command.Item>
            </Command.Group>
          )}

          {!value.trim() && (
            <Command.Group heading="L'admin a dit…">
              {EXAMPLES.map((ex) => (
                <Command.Item key={ex} value={ex} onSelect={() => search(ex)} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted">
                  <Coffee size={15} />« {ex} »
                </Command.Item>
              ))}
            </Command.Group>
          )}

          <Command.Group heading="Commandes en cours">
            {issues.slice(0, 8).map((i) => (
              <Command.Item
                key={i.id}
                value={`${i.title} ${i.component} ${i.id}`}
                onSelect={() => go(`/kafe/issues/${i.id}`)}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted"
              >
                <Ticket size={15} />
                <span className="truncate text-cream">{i.title}</span>
                <span className="ml-auto shrink-0 font-mono text-[11px]">{i.component}</span>
              </Command.Item>
            ))}
          </Command.Group>

          <Command.Group heading="Tables (composants)">
            {components.map((c) => (
              <Command.Item
                key={c}
                value={`composant ${c}`}
                onSelect={() => go(`/kafe?component=${encodeURIComponent(c)}&status=all`)}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted"
              >
                <Layers size={15} /> {c}
              </Command.Item>
            ))}
          </Command.Group>

          <Command.Group heading="Aller à">
            <Command.Item value="aller comptoir accueil" onSelect={() => go("/kafe")} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted">
              <Coffee size={15} /> Le Comptoir
            </Command.Item>
            <Command.Item value="aller salle des machines ops sante" onSelect={() => go("/kafe/ops")} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted">
              <ServerCog size={15} /> Salle des machines (santé, alertes, runbook)
            </Command.Item>
            {MUSEUM_URL && (
              <Command.Item
                value="musee 2046 application sujet"
                onSelect={() => window.open(MUSEUM_URL, "_blank", "noopener")}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted"
              >
                <Zap size={15} /> Ouvrir MUSEUM 2046 (l&apos;application surveillée)
              </Command.Item>
            )}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

export function SearchTrigger() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("kafe:search"))}
      className="flex w-full max-w-sm min-w-0 items-center gap-2 rounded-lg border border-line bg-bg/50 px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:border-caramel/60"
      aria-label="Chercher une erreur (Ctrl K)"
    >
      <Search size={14} className="shrink-0" />
      <span className="truncate">
        <span className="sm:hidden">Chercher…</span>
        <span className="hidden sm:inline">Que s&apos;est-il passé ? « hier après-midi »…</span>
      </span>
      <span className="kbd ml-auto hidden sm:inline">Ctrl K</span>
    </button>
  );
}

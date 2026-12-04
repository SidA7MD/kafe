"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCheck, Coffee, EyeOff, Hand, Save } from "lucide-react";
import type { Status } from "@/db/schema";
import { cupNow, newCup, verdict } from "@/lib/kafe/cup";
import { duration } from "@/lib/kafe/format";
import { saveNotes, setIssueStatus } from "@/app/kafe/actions";
import { StatusPill } from "./RoastBadge";

export function StatusPanel({
  id,
  status,
  notes,
  assignee,
  ttd,
  temp,
}: {
  id: string;
  status: Status;
  notes: string | null;
  assignee: string | null;
  ttd: number | null;
  temp: number | null;
}) {
  const [pending, start] = useTransition();
  const [n, setN] = useState(notes ?? "");
  const [a, setA] = useState(assignee ?? "");

  function move(next: Status) {
    start(async () => {
      if (next === "diagnosed") {
        const cup = cupNow();
        await setIssueStatus(id, next, cup);
        const v = verdict(cup.temp);
        toast(`${v.label}`, {
          description: `Diagnostic en ${duration(cup.elapsedS)}, café à ${cup.temp} °C.`,
          icon: <Coffee size={16} className={v.tone === "hot" ? "text-caramel" : "text-muted"} />,
          action: { label: "Nouveau café", onClick: () => newCup() },
          duration: 8000,
        });
      } else {
        await setIssueStatus(id, next);
        toast.success("Statut mis à jour");
      }
    });
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg text-cream">Service</h3>
        <StatusPill status={status} />
      </div>
      {ttd != null && (
        <p className="mt-2 text-xs text-muted">
          Diagnostiqué en <span className="text-cream">{duration(ttd)}</span>
          {temp != null && (
            <>
              {" "}· café à <span className={temp >= 60 ? "text-caramel" : "text-cream"}>{temp} °C</span>
            </>
          )}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-ghost" disabled={pending || status === "investigating"} onClick={() => move("investigating")}>
          <Hand size={15} /> Je prends
        </button>
        <button className="btn btn-primary" disabled={pending || status === "diagnosed"} onClick={() => move("diagnosed")}>
          <Coffee size={15} /> Diagnostiqué
        </button>
        <button className="btn btn-ghost" disabled={pending || status === "resolved"} onClick={() => move("resolved")}>
          <CheckCheck size={15} /> Résolu
        </button>
        <button className="btn btn-ghost" disabled={pending || status === "ignored"} onClick={() => move("ignored")}>
          <EyeOff size={15} /> Ignorer
        </button>
      </div>
      <form
        className="mt-4 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            await saveNotes(id, n, a);
            toast.success("Notes enregistrées");
          });
        }}
      >
        <label className="eyebrow" htmlFor="assignee">
          Transmis à
        </label>
        <input id="assignee" className="input" value={a} onChange={(e) => setA(e.target.value)} placeholder="ex. équipe 3D, Léa" />
        <label className="eyebrow mt-2 block" htmlFor="notes">
          Notes de l&apos;admin
        </label>
        <textarea
          id="notes"
          className="input min-h-24 resize-y"
          value={n}
          onChange={(e) => setN(e.target.value)}
          placeholder="Ce que vous avez compris, ce qui reste à vérifier…"
        />
        <button className="btn btn-ghost w-full" disabled={pending}>
          <Save size={15} /> Enregistrer
        </button>
      </form>
    </div>
  );
}

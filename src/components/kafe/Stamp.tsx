import type { Status } from "@/db/schema";

const STAMP: Record<Status, { label: string; color: string }> = {
  new: { label: "À traiter", color: "text-lvl-error" },
  investigating: { label: "En cours", color: "text-carbon" },
  diagnosed: { label: "Diagnostiqué", color: "text-caramel" },
  resolved: { label: "Servi", color: "text-lvl-info" },
  ignored: { label: "Ignoré", color: "text-muted" },
};

/** The rubber stamp on an order: its status, inked on the sheet. */
export function Stamp({ status, className = "" }: { status: Status; className?: string }) {
  const s = STAMP[status];
  return (
    <span className={`stamp ${s.color} ${className}`} aria-label={`Statut : ${s.label}`}>
      {s.label}
    </span>
  );
}

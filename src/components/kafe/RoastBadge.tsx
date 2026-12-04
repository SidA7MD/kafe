import type { Level, Status } from "@/db/schema";
import { LEVEL_META, STATUS_META } from "@/lib/kafe/format";

function Bean({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 10 14" className="h-3 w-2" aria-hidden>
      <ellipse cx="5" cy="7" rx="4" ry="6" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 1.5c-1.6 2.5 1.6 8.5 0 11" fill="none" stroke={filled ? "var(--c-surface)" : "currentColor"} strokeWidth="1" />
    </svg>
  );
}

/** Severity shown as a roast level: an icon, a word and a colour, never colour alone. */
export function RoastBadge({ level, showRoast = true }: { level: Level; showRoast?: boolean }) {
  const m = LEVEL_META[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${m.bg} ${m.color} ${level === "fatal" ? "glow-fatal" : ""}`}
      title={`Niveau ${m.label} (torréfaction ${m.roast})`}
    >
      <span className="flex gap-px">
        {[1, 2, 3, 4].map((i) => (
          <Bean key={i} filled={i <= m.beans} />
        ))}
      </span>
      <span className="font-mono uppercase">{m.label}</span>
      {showRoast && <span className="text-cream/70">· {m.roast}</span>}
    </span>
  );
}

export function StatusPill({ status }: { status: Status }) {
  const m = STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

export function Sparkline({ values, level }: { values: number[]; level: Level }) {
  const max = Math.max(1, ...values);
  const w = 96;
  const h = 26;
  const step = w / values.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={`h-6 w-24 ${LEVEL_META[level].color}`} aria-hidden>
      {values.map((v, i) => {
        const bh = v ? Math.max(2, (v / max) * (h - 2)) : 1;
        return (
          <rect
            key={i}
            x={i * step + 0.5}
            y={h - bh}
            width={Math.max(1, step - 1.2)}
            height={bh}
            rx="1"
            fill="currentColor"
            opacity={v ? 0.85 : 0.18}
          />
        );
      })}
    </svg>
  );
}

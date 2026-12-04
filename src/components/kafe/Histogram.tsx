"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

type Bucket = { t: string; errors: number; warns: number };

const fmt = (iso: string, unit: "hour" | "day") =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    ...(unit === "hour" ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { weekday: "short", day: "numeric", month: "short" }),
  }).format(new Date(iso));

/** Problems per hour. Click a bar to zoom the whole console on that hour. */
export function Histogram({
  buckets,
  unit,
  height = 120,
  interactive = true,
}: {
  buckets: Bucket[];
  unit: "hour" | "day";
  height?: number;
  interactive?: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...buckets.map((b) => b.errors + b.warns));
  const total = buckets.reduce((s, b) => s + b.errors + b.warns, 0);
  const W = 1000;
  const H = height;
  const pad = 18;
  const bw = W / Math.max(1, buckets.length);
  const peakIndex = buckets.reduce((best, b, i, arr) => (b.errors + b.warns > arr[best].errors + arr[best].warns ? i : best), 0);

  function zoom(i: number) {
    if (!interactive) return;
    const step = unit === "hour" ? 3600_000 : 86_400_000;
    const from = new Date(buckets[i].t);
    const next = new URLSearchParams(params.toString());
    next.set("from", from.toISOString());
    next.set("to", new Date(from.getTime() + step - 1).toISOString());
    next.set("label", fmt(buckets[i].t, unit));
    router.push(`/kafe?${next.toString()}`);
  }

  const shown = hover ?? peakIndex;
  const tick = Math.max(1, Math.ceil(buckets.length / 8));

  return (
    <div className="relative">
      <div className="mb-2 flex items-baseline justify-between gap-3 text-xs">
        <span className="text-muted">
          {total ? (
            <>
              {hover === null ? "Pic" : "Créneau"} :{" "}
              <span className="text-cream">{fmt(buckets[shown].t, unit)}</span> ·{" "}
              <span className="text-lvl-error">{buckets[shown].errors} erreurs</span> ·{" "}
              <span className="text-lvl-warn">{buckets[shown].warns} alertes</span>
            </>
          ) : (
            "Aucun problème sur la période. Comptoir propre."
          )}
        </span>
        {interactive && total > 0 && <span className="hidden text-muted sm:inline">Cliquez une barre pour zoomer</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H + pad}`} className="w-full" preserveAspectRatio="none" style={{ height: H + pad }} role="img" aria-label="Problèmes par créneau">
        {[0.5, 1].map((f) => (
          <line key={f} x1="0" x2={W} y1={H - f * (H - 6)} y2={H - f * (H - 6)} stroke="var(--c-border)" strokeDasharray="3 5" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {buckets.map((b, i) => {
          const eh = (b.errors / max) * (H - 6);
          const wh = (b.warns / max) * (H - 6);
          const active = i === hover;
          return (
            <g
              key={b.t}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => zoom(i)}
              className={interactive ? "cursor-pointer" : ""}
            >
              <rect x={i * bw} y="0" width={bw} height={H} fill={active ? "var(--c-surface-2)" : "transparent"} />
              {b.warns > 0 && <rect x={i * bw + bw * 0.14} y={H - eh - wh} width={bw * 0.72} height={wh} fill="var(--c-warn)" opacity={0.8} rx="1.5" />}
              {b.errors > 0 && <rect x={i * bw + bw * 0.14} y={H - eh} width={bw * 0.72} height={eh} fill="var(--c-error)" rx="1.5" />}
              {b.errors + b.warns === 0 && <rect x={i * bw + bw * 0.14} y={H - 1.5} width={bw * 0.72} height={1.5} fill="var(--c-border)" />}
            </g>
          );
        })}
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--c-border)" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative mt-1 h-4 font-mono text-[10px] text-muted">
        {buckets.map((b, i) =>
          i % tick === 0 ? (
            <span key={b.t} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / buckets.length) * 100}%` }}>
              {new Intl.DateTimeFormat("fr-FR", {
                timeZone: "Europe/Paris",
                ...(unit === "hour" ? { hour: "2-digit" } : { day: "numeric", month: "short" }),
              }).format(new Date(b.t))}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

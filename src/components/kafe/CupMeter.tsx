"use client";
import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cupNow, newCup, verdict } from "@/lib/kafe/cup";

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

/** The hot-cup timer: the admin's coffee cools while they investigate. */
export function CupMeter({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<{ temp: number; elapsedS: number } | null>(null);

  useEffect(() => {
    const tick = () => setState(cupNow());
    tick();
    const id = setInterval(tick, 1000);
    window.addEventListener("kafe:new-cup", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("kafe:new-cup", tick);
    };
  }, []);

  const temp = state?.temp ?? 75;
  const heat = Math.min(1, Math.max(0, (temp - 30) / 45)); // 1 = hot, 0 = cold
  const liquid = mix([58, 44, 36], [120, 64, 30], heat);
  const ring = mix([110, 140, 160], [232, 140, 70], heat);
  const steam = Math.max(0, (temp - 42) / 33);
  const v = verdict(temp);
  const mm = state ? `${Math.floor(state.elapsedS / 60)}:${String(state.elapsedS % 60).padStart(2, "0")}` : "0:00";

  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2/50 py-1.5 pr-2 pl-1.5"
      title={`${v.label} Le café refroidit depuis ${mm}.`}
    >
      <svg viewBox="0 0 64 64" className="h-11 w-11 shrink-0" aria-hidden>
        <g className="steam" style={{ ["--steam" as string]: steam.toFixed(2) }} stroke={ring} strokeWidth="2.2" fill="none" strokeLinecap="round">
          <path d="M22 18c-3-4 3-6 0-11" />
          <path d="M30 18c-3-4 3-6 0-11" />
          <path d="M38 18c-3-4 3-6 0-11" />
        </g>
        <ellipse cx="30" cy="55" rx="22" ry="4" fill="var(--c-surface)" stroke="var(--c-border)" />
        <path d="M46 27h3.5a6.5 6.5 0 0 1 0 13H45" fill="none" stroke="var(--c-text)" strokeOpacity=".75" strokeWidth="3" />
        <path d="M12 22h36v13a18 18 0 0 1-36 0z" fill="var(--c-surface)" stroke="var(--c-text)" strokeOpacity=".75" strokeWidth="2" />
        <path d="M14.5 26h31v9a15.5 15.5 0 0 1-31 0z" fill={liquid} />
        <ellipse cx="30" cy="26" rx="15.5" ry="2.2" fill={ring} opacity={0.35 + heat * 0.4} />
      </svg>
      <div className="leading-none">
        <div className="flex items-baseline gap-1">
          <span className="font-display text-2xl tabular-nums" style={{ color: ring }}>
            {temp}
          </span>
          <span className="text-xs text-muted">°C</span>
        </div>
        {!compact && <div className="mt-1 font-mono text-[10.5px] text-muted tabular-nums">{mm} au comptoir</div>}
      </div>
      <button
        type="button"
        onClick={() => newCup()}
        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-cream"
        aria-label="Nouveau café (relancer le chrono)"
        title="Nouveau café"
      >
        <RotateCcw size={14} />
      </button>
    </div>
  );
}

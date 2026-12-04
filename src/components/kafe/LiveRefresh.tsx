"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-fetches the server data every few seconds so new errors appear live during the demo. */
export function LiveRefresh({ everyMs = 8000 }: { everyMs?: number }) {
  const router = useRouter();
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => clearInterval(id);
  }, [on, everyMs, router]);
  return (
    <button
      type="button"
      onClick={() => setOn((v) => !v)}
      className="hidden items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-cream md:flex"
      title={on ? "Mise à jour automatique toutes les 8 s" : "Mise à jour en pause"}
    >
      <span className="relative flex h-2 w-2">
        {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lvl-info opacity-60" />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${on ? "bg-lvl-info" : "bg-muted"}`} />
      </span>
      {on ? "En direct" : "En pause"}
    </button>
  );
}

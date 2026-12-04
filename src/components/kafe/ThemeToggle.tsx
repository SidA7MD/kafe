"use client";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const isRoast = () => document.documentElement.dataset.theme === "roast";

/** Order pad (light, default) or Dark Roast. */
export function ThemeToggle() {
  const roast = useSyncExternalStore(subscribe, isRoast, () => false);
  function toggle() {
    const next = !roast;
    if (next) document.documentElement.dataset.theme = "roast";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("kafe:theme", next ? "roast" : "");
    } catch {}
    listeners.forEach((l) => l());
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className="shrink-0 rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-cream"
      aria-label={roast ? "Passer au bon de commande (clair)" : "Passer en Dark Roast (sombre)"}
      title={roast ? "Bon de commande" : "Dark Roast"}
    >
      {roast ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

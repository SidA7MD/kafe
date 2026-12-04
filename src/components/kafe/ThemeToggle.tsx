"use client";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const isLatte = () => document.documentElement.dataset.theme === "latte";

export function ThemeToggle() {
  const latte = useSyncExternalStore(subscribe, isLatte, () => false);
  function toggle() {
    const next = !latte;
    if (next) document.documentElement.dataset.theme = "latte";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("kafe:theme", next ? "latte" : "");
    listeners.forEach((l) => l());
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-xl border border-line p-2 text-muted transition-colors hover:border-caramel/60 hover:text-cream"
      aria-label={latte ? "Passer en Dark Roast" : "Passer en Latte"}
      title={latte ? "Dark Roast" : "Latte"}
    >
      {latte ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}

import type { Level, Source, Status } from "@/db/schema";

export const TZ = "Europe/Paris";

export const LEVEL_META: Record<Level, { roast: string; label: string; color: string; bg: string; beans: number }> = {
  debug: { roast: "Lait", label: "debug", color: "text-muted", bg: "bg-muted/15 border-muted/30", beans: 0 },
  info: { roast: "Noisette", label: "info", color: "text-lvl-info", bg: "bg-lvl-info/12 border-lvl-info/35", beans: 1 },
  warn: { roast: "Café", label: "warn", color: "text-lvl-warn", bg: "bg-lvl-warn/12 border-lvl-warn/40", beans: 2 },
  error: { roast: "Serré", label: "error", color: "text-lvl-error", bg: "bg-lvl-error/12 border-lvl-error/40", beans: 3 },
  fatal: { roast: "Brûlé", label: "fatal", color: "text-lvl-fatal", bg: "bg-lvl-fatal/15 border-lvl-fatal/60", beans: 4 },
};

export const STATUS_META: Record<Status, { label: string; dot: string }> = {
  new: { label: "Nouveau", dot: "bg-lvl-error" },
  investigating: { label: "En cours", dot: "bg-lvl-warn" },
  diagnosed: { label: "Diagnostiqué", dot: "bg-caramel" },
  resolved: { label: "Résolu", dot: "bg-lvl-info" },
  ignored: { label: "Ignoré", dot: "bg-muted" },
};

const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });

export function ago(d: Date | string, now = Date.now()): string {
  const diff = (new Date(d).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "à l'instant";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export function when(d: Date | string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "medium" }) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, ...opts }).format(new Date(d));
}

export function clock(d: Date | string, seconds = true) {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(new Date(d));
}

export function duration(s: number | null | undefined) {
  if (s == null) return "—";
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${String(s % 60).padStart(2, "0")}`;
}

export function compact(n: number) {
  return new Intl.NumberFormat("fr-FR", { notation: n >= 10000 ? "compact" : "standard" }).format(n);
}

/** Current time (server components render per request). */
export function nowMs() {
  return Date.now();
}

/** The three levels an error can come from. */
export const SOURCE_META: Record<Source, { label: string; short: string }> = {
  client: { label: "Navigateur", short: "navigateur" },
  server: { label: "Serveur", short: "serveur" },
  database: { label: "Base de données", short: "base de données" },
};

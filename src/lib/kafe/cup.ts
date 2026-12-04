/**
 * "La tasse": Newton's law of cooling, 75 °C → 40 °C in 10 minutes (room at 22 °C).
 * The timer starts when the admin opens the console, and stops when an issue is diagnosed.
 */
const ROOM = 22;
const HOT = 75;
const K = Math.log((HOT - ROOM) / (40 - ROOM)) / 600;
const KEY = "kafe:shift-start";

export function temperatureAt(elapsedS: number) {
  return ROOM + (HOT - ROOM) * Math.exp(-K * Math.max(0, elapsedS));
}

export function shiftStart(): number {
  if (typeof window === "undefined") return Date.now();
  const v = Number(sessionStorage.getItem(KEY));
  if (v) return v;
  const now = Date.now();
  sessionStorage.setItem(KEY, String(now));
  return now;
}

export function newCup() {
  sessionStorage.setItem(KEY, String(Date.now()));
  window.dispatchEvent(new Event("kafe:new-cup"));
}

export function cupNow() {
  const elapsedS = Math.round((Date.now() - shiftStart()) / 1000);
  return { elapsedS, temp: Math.round(temperatureAt(elapsedS)) };
}

export function verdict(temp: number) {
  if (temp >= 60) return { label: "Servi chaud, c'est gagné !", tone: "hot" as const };
  if (temp >= 40) return { label: "Tiède, mais ça passe.", tone: "warm" as const };
  return { label: "Café froid. On refait un tour ?", tone: "cold" as const };
}

import * as chrono from "chrono-node";

export type ParsedQuery = { q: string; from?: Date; to?: Date; label?: string };

const DAY = 86_400_000;
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const at = (d: Date, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);

const PARTS: Record<string, [number, number, string]> = {
  matin: [6, 12, "matin"],
  midi: [11, 14, "midi"],
  "après-midi": [12, 18, "après-midi"],
  "apres-midi": [12, 18, "après-midi"],
  "après midi": [12, 18, "après-midi"],
  aprem: [12, 18, "après-midi"],
  soir: [18, 24, "soir"],
  nuit: [0, 6, "nuit"],
};
const PART_RE = "(matin|midi|apr[eè]s[- ]midi|aprem|soir|nuit)";

/**
 * Turns an admin's French phrase into a search: "erreur inspecteur hier après-midi"
 * → { q: "erreur inspecteur", from: yesterday 12:00, to: yesterday 18:00 }.
 * Runs in the browser, so "hier" means the admin's own local day.
 */
export function parseFrenchQuery(input: string, now = new Date()): ParsedQuery {
  let text = ` ${input.toLowerCase()} `;
  let day: Date | undefined;
  let dayLabel = "";
  let from: Date | undefined;
  let to: Date | undefined;
  let label: string | undefined;
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  // Relative spans: "il y a 2 heures", "depuis 30 min", "dernière heure"
  const rel = take(/\b(?:il y a|depuis|dans les|les)\s+(\d+)\s*(min(?:utes?)?|h(?:eures?)?|j(?:ours?)?)\b(?:\s+derni[eè]res?)?/);
  if (rel) {
    const n = Number(rel[1]);
    const unit = rel[2][0];
    const ms = unit === "m" ? n * 60_000 : unit === "h" ? n * 3_600_000 : n * DAY;
    from = new Date(now.getTime() - ms);
    to = now;
    label = `${n} ${unit === "m" ? "min" : unit === "h" ? "h" : "j"} dernières`;
  } else if (take(/\b(la )?derni[eè]re heure\b/)) {
    from = new Date(now.getTime() - 3_600_000);
    to = now;
    label = "dernière heure";
  }

  // Named days
  if (!from) {
    if (take(/\bavant[- ]hier\b/)) {
      day = new Date(startOfDay(now).getTime() - 2 * DAY);
      dayLabel = "avant-hier";
    } else if (take(/\bhier\b/)) {
      day = new Date(startOfDay(now).getTime() - DAY);
      dayLabel = "hier";
    } else if (take(/\baujourd'?hui\b/)) {
      day = startOfDay(now);
      dayLabel = "aujourd'hui";
    } else if (take(/\bcette semaine\b/)) {
      from = new Date(startOfDay(now).getTime() - ((now.getDay() + 6) % 7) * DAY);
      to = now;
      label = "cette semaine";
    } else if (take(/\b(la )?semaine derni[eè]re\b/)) {
      const monday = new Date(startOfDay(now).getTime() - ((now.getDay() + 6) % 7) * DAY);
      from = new Date(monday.getTime() - 7 * DAY);
      to = monday;
      label = "semaine dernière";
    } else {
      const wd = take(new RegExp(`\\b(${WEEKDAYS.join("|")})( dernier)?\\b`));
      if (wd) {
        const target = WEEKDAYS.indexOf(wd[1]);
        const diff = (now.getDay() - target + 7) % 7 || 7;
        day = new Date(startOfDay(now).getTime() - diff * DAY);
        dayLabel = wd[1];
      }
    }
  }

  // "ce matin", "cet après-midi", "ce soir", "cette nuit"
  const thisPart = take(new RegExp(`\\b(?:ce|cet|cette)\\s+${PART_RE}\\b`));
  if (thisPart && !day && !from) {
    day = startOfDay(now);
    dayLabel = "aujourd'hui";
  }
  const part = thisPart ?? take(new RegExp(`\\b(?:dans la |en |le |l')?${PART_RE}\\b`));
  // Hour: "14h", "vers 14h30", "à 9h"
  const hour = take(/\b(?:vers |à |a |autour de )?(\d{1,2})\s*h\s*(\d{2})?\b/);

  if (!from && !day && (part || hour)) {
    day = startOfDay(now);
    dayLabel = "aujourd'hui";
  }

  // Explicit dates: "30 novembre", "le 28/11"
  if (!from && !day) {
    const results = chrono.fr.parse(text, now, { forwardDate: false });
    if (results.length) {
      const r = results[0];
      text = text.replace(r.text, " ");
      const d = r.start.date();
      day = startOfDay(d);
      dayLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(d);
    }
  }

  if (day && !from) {
    if (hour) {
      const h = Number(hour[1]);
      const m = Number(hour[2] ?? 0);
      from = new Date(at(day, h, m).getTime() - 3_600_000);
      to = new Date(at(day, h, m).getTime() + 3_600_000);
      label = `${dayLabel} vers ${h} h${hour[2] ? ` ${hour[2]}` : ""}`;
    } else if (part) {
      const key = Object.keys(PARTS).find((k) => part[1].replace("è", "e") === k.replace("è", "e")) ?? "matin";
      const [h1, h2, name] = PARTS[key];
      from = at(day, h1);
      to = at(day, h2 === 24 ? 23 : h2, h2 === 24 ? 59 : 0);
      label =
        dayLabel === "aujourd'hui" ? `${name === "après-midi" ? "cet" : name === "nuit" ? "cette" : "ce"} ${name}` : `${dayLabel} ${name}`;
    } else {
      from = day;
      to = new Date(day.getTime() + DAY - 1);
      label = dayLabel;
    }
    if (to > now && from < now) to = now;
  }

  const q = text
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w.replace(/[.,;:!?«»"]/g, "")))
    .join(" ")
    .trim();
  return { q, from, to, label };
}

const STOPWORDS = new Set(
  (
    "erreur erreurs bug bugs plantage plantages planté plante planter plantait crash crashé problème problèmes souci " +
    "ça ca a à les des de du la le l' sur qui et en dans il y on ont dit que des utilisateurs utilisateur " +
    "un une est était quand pour avec par chez mon ma mes ce cette au aux vers"
  ).split(" "),
);

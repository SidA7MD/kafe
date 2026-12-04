import type { IssueDetail } from "./queries";
import { SOURCE_META } from "./format";

const fmt = (d: Date | string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" }).format(new Date(d));

const STATUS_FR = {
  new: "Nouveau",
  investigating: "En cours",
  diagnosed: "Diagnostiqué",
  resolved: "Résolu",
  ignored: "Ignoré",
} as const;

/** "Bon de commande": the hand-off report for the dev team, in Markdown. */
export function buildReport(d: IssueDetail, origin: string): string {
  const { issue } = d;
  const last = d.events[0];
  const frames = (last?.stack ?? []).filter((f) => f.inApp).slice(0, 6);
  const crumbs = (last?.breadcrumbs ?? []).slice(-8);

  const lines = [
    `## ☕ ${issue.title}`,
    "",
    `| | |`,
    `| --- | --- |`,
    `| Composant | \`${issue.component}\` (${SOURCE_META[issue.source].short}) |`,
    `| Gravité | ${issue.level} |`,
    `| Statut | ${STATUS_FR[issue.status]} |`,
    `| Première / dernière occurrence | ${fmt(issue.firstSeen)} / ${fmt(issue.lastSeen)} |`,
    `| Impact | ${issue.eventCount} occurrence(s), ${issue.usersAffected} utilisateur(s) |`,
    `| Version d'apparition | ${issue.firstRelease ?? "inconnue"} |`,
    `| Navigateurs | ${d.browsers.map((b) => `${b.label} (${b.n})`).join(", ") || "n/a"} |`,
    "",
  ];

  if (d.hints.length) {
    lines.push("### Pistes de cause", "");
    for (const h of d.hints) lines.push(`- **${h.title}**${h.detail ? ` : ${h.detail}` : ""}`);
    lines.push("");
  }

  if (crumbs.length) {
    lines.push("### Ce que l'utilisateur a fait juste avant", "");
    crumbs.forEach((c, i) => lines.push(`${i + 1}. ${c.message}`));
    lines.push("");
  }

  if (frames.length) {
    lines.push("### Pile d'appels (code de l'application)", "", "```");
    for (const f of frames) lines.push(`at ${f.fn} (${f.file}:${f.line ?? "?"}:${f.col ?? "?"})`);
    lines.push("```", "");
  }

  if (d.related.length) {
    lines.push("### Logs liés (même requête)", "");
    for (const r of d.related.slice(0, 5)) lines.push(`- ${fmt(r.createdAt)} · ${SOURCE_META[r.source].short} · ${r.level} · ${r.component} : ${r.message}`);
    lines.push("");
  }

  if (issue.notes) lines.push("### Notes de l'admin", "", issue.notes, "");
  if (last) {
    lines.push(
      "### Dernière occurrence",
      "",
      `- Date : ${fmt(last.createdAt)}`,
      `- URL : ${last.url ?? "n/a"}`,
      `- Requête : ${last.requestId ?? "n/a"}`,
      `- Navigateur : ${last.browser ?? "n/a"} / ${last.os ?? "n/a"}`,
      "",
    );
  }
  lines.push(`[Ouvrir dans Kafé](${origin}/kafe/issues/${issue.id})`);
  return lines.join("\n");
}

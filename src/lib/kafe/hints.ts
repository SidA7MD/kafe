import type { Issue, KafeEvent } from "@/db/schema";

export type Hint = {
  kind: "release" | "browser" | "device" | "burst" | "fetch" | "server" | "regression" | "users" | "slow" | "input" | "deploy";
  title: string;
  detail?: string;
  href?: string;
  strength: "forte" | "moyenne";
};

type Count = { label: string; n: number };

type Input = {
  issue: Issue;
  events: KafeEvent[];
  browsers: Count[];
  devices: Count[];
  releases: Count[];
  hourly: { t: string; errors: number }[];
  related: (KafeEvent & { issueTitle: string | null })[];
  release?: { name: string; liveSince: Date; previous: string[] };
};

const pct = (n: number, total: number) => Math.round((n / Math.max(1, total)) * 100);

const parisHour = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

/**
 * Rule-based cause hints. Fast, explainable, no AI needed:
 * each rule turns a pattern in the occurrences into one sentence an admin can act on.
 */
export function computeHints(x: Input): Hint[] {
  const hints: Hint[] = [];
  const total = x.issue.eventCount;

  // 1. Another problem shares the request ID: a SQL error, a server error, or an HTTP error from the web server
  //    (e.g. a 3D model answered 404). The real cause is probably there, not where the crash shows.
  const upstream = x.related.filter(
    (e) =>
      (e.level === "warn" || e.level === "error" || e.level === "fatal") &&
      (e.source !== x.issue.source || (e.statusCode ?? 0) >= 400 || e.component === "serveur web"),
  );
  if (x.issue.source === "client" && upstream.length) {
    const s = upstream.find((e) => e.source === "database") ?? upstream.find((e) => e.source === "server") ?? upstream[0];
    const what =
      s.source === "database"
        ? "une erreur SQL"
        : s.source === "server"
          ? "une erreur serveur"
          : s.errorType === "FichierIntrouvable"
            ? "un fichier introuvable"
            : s.statusCode && s.statusCode >= 400
              ? `une réponse HTTP ${s.statusCode}`
              : "un incident réseau";
    hints.push({
      kind: "server",
      strength: "forte",
      title: `Causée par ${what} dans ${s.component}`,
      detail: `${s.errorType ? `${s.errorType} : ` : ""}${s.message} (même identifiant de requête ${s.requestId}).`,
      href: s.issueId ? `/kafe/issues/${s.issueId}` : undefined,
    });
  }
  if (x.issue.source === "database") {
    const ctx = (x.events[0]?.context ?? {}) as Record<string, string | undefined>;
    hints.push({
      kind: "server",
      strength: "forte",
      title: `Erreur SQL ${ctx.sqlstate ?? ""}${ctx.famille ? ` : ${ctx.famille}` : ""}`.trim(),
      detail: [ctx.table && `table ${ctx.table}`, ctx.contrainte && `contrainte ${ctx.contrainte}`, ctx.requete && `requête : ${ctx.requete.slice(0, 160)}`]
        .filter(Boolean)
        .join(" · ") || undefined,
    });
  }
  // The other way round: this issue is upstream (server, SQL, HTTP error) and broke the interface.
  const isUpstream =
    x.issue.source !== "client" || x.issue.component === "serveur web" || x.events.some((e) => (e.statusCode ?? 0) >= 400);
  const clientEffects = x.related.filter((e) => e.source === "client" && e.issueId && (e.level === "error" || e.level === "fatal"));
  if (isUpstream && clientEffects.length) {
    const c = clientEffects[0];
    hints.push({
      kind: "server",
      strength: "forte",
      title: `Fait planter l'interface : ${c.component}`,
      detail: `Côté navigateur : ${c.errorType ?? ""} ${c.message}`.trim(),
      href: `/kafe/issues/${c.issueId}`,
    });
  }

  // 2. The last action before the crash was a failing API call.
  const lastFetchFailures = x.events
    .map((e) => [...(e.breadcrumbs ?? [])].reverse().find((b) => b.type === "fetch"))
    .filter((b) => b && (b.level === "error" || b.level === "warn"));
  if (x.issue.source === "client" && lastFetchFailures.length >= Math.max(1, x.events.length * 0.5)) {
    hints.push({
      kind: "fetch",
      strength: "forte",
      title: "Précédée d'une requête réseau en échec",
      detail: `Dans ${pct(lastFetchFailures.length, x.events.length)} % des cas : ${lastFetchFailures[0]!.message}`,
    });
  }

  // 3. Appeared with a new release.
  const rel = x.release;
  const gapMin = rel ? Math.round((x.issue.firstSeen.getTime() - rel.liveSince.getTime()) / 60_000) : Infinity;
  if (rel && rel.previous.length && gapMin >= 0 && gapMin <= 24 * 60) {
    hints.push({
      kind: "release",
      strength: "forte",
      title: `Apparue ${gapMin < 60 ? `${gapMin} min` : `${Math.round(gapMin / 60)} h`} après la mise en ligne de la version ${rel.name}`,
      detail: `Jamais vue avec la version précédente (${rel.previous.slice(0, 3).join(", ")}). Piste : relire ce déploiement, ou revenir en arrière.`,
    });
  }

  // 4. Concentrated on one browser or device type.
  const topBrowser = x.browsers[0];
  if (topBrowser && total >= 3 && x.browsers.length > 0 && pct(topBrowser.n, total) >= 80 && topBrowser.label !== "inconnu") {
    hints.push({
      kind: "browser",
      strength: x.browsers.length > 1 || pct(topBrowser.n, total) === 100 ? "forte" : "moyenne",
      title: `${pct(topBrowser.n, total)} % des occurrences sur ${topBrowser.label}`,
      detail: "Piste : API non supportée, cache ou extension propre à ce navigateur.",
    });
  }
  const topDevice = x.devices[0];
  if (topDevice && total >= 3 && topDevice.label === "mobile" && pct(topDevice.n, total) >= 80) {
    hints.push({
      kind: "device",
      strength: "moyenne",
      title: `${pct(topDevice.n, total)} % sur mobile`,
      detail: "Piste : affichage réduit, réseau lent ou geste tactile.",
    });
  }

  // 5. A burst: most occurrences within one hour.
  const peak = x.hourly.reduce((m, b) => (b.errors > m.errors ? b : m), { t: "", errors: 0 });
  if (peak.errors >= 5 && pct(peak.errors, total) >= 40) {
    hints.push({
      kind: "burst",
      strength: "moyenne",
      title: `Pic ${parisHour(peak.t)}`,
      detail: `${peak.errors} occurrences sur cette heure (${pct(peak.errors, total)} % du total). Vérifier un déploiement, un cron ou une charge à ce moment.`,
    });
  }

  // 6. Regression.
  if (x.issue.regressedAt) {
    hints.push({
      kind: "regression",
      strength: "forte",
      title: "Régression : l'erreur était marquée résolue",
      detail: "Le correctif précédent n'a pas suffi ou a été annulé par un déploiement.",
    });
  }

  // 7. Slow requests.
  const slow = x.events.filter((e) => (e.durationMs ?? 0) > 2000);
  if (slow.length >= Math.max(1, x.events.length * 0.5)) {
    const avg = Math.round(slow.reduce((s, e) => s + (e.durationMs ?? 0), 0) / slow.length);
    hints.push({
      kind: "slow",
      strength: "moyenne",
      title: `Lenteur : ${(avg / 1000).toFixed(1)} s en moyenne`,
      detail:
        x.issue.component === "serveur web"
          ? "Piste : fichier trop lourd (compresser l'image ou le modèle 3D), pas de cache CDN, ou réseau mobile."
          : "Piste : requête base de données sans index, service externe lent ou absence de cache.",
    });
  }

  // 8. Impact on one user only: likely data-specific.
  if (total >= 3 && x.issue.usersAffected === 1) {
    hints.push({
      kind: "users",
      strength: "moyenne",
      title: "Un seul utilisateur touché",
      detail: "Probablement lié à son appareil ou à ses réglages plutôt qu'au code en général.",
    });
  }

  // 9. A JS file that no longer exists: a tab opened before a deployment asks for the old version's chunk.
  if (/dynamically imported module|ChunkLoadError|Loading chunk|Importing a module script failed/i.test(`${x.issue.errorType} ${x.issue.title}`)) {
    hints.unshift({
      kind: "deploy",
      strength: "forte",
      title: "Onglet ouvert avant un déploiement",
      detail:
        "Le navigateur demande un fichier JavaScript de l'ancienne version, supprimé par la mise en ligne. Piste : recharger la page en cas d'échec d'import, ou garder les anciens fichiers quelques heures.",
    });
  }

  return hints;
}

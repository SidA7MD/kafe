/**
 * Recreates "yesterday" in MUSEUM 2046 (the general-subject app):
 * release a1b2c3d, deployed at 13:50, renamed the James Webb 3D model (nasa-webb.glb → nasa-jwst.glb)
 * but the collection entry INN-2021-002 still points to the old file. From 14:02, every visitor who opens
 * "Le miroir d'or" from the Chronoscope and asks for the 3D view gets a 404 on the model, then the 3D inspector
 * crashes (SceneBoundary shows the illustration instead, with an incident code).
 * The admin left at 15:45. The message only says « ça a planté hier ».
 *
 * Run with: npm run db:seed (the story always happens "yesterday", Paris time).
 */
import { eq } from "drizzle-orm";
import { db, pg } from "./index";
import { events, issues } from "./schema";
import { ingestEvents } from "../lib/kafe/ingest";
import type { EventInput } from "../lib/kafe/schema";

const OLD = "9f8e7d6";
const NEW = "a1b2c3d";
const SITE = (process.env.NEXT_PUBLIC_MUSEUM_URL ?? "https://musee-2046.vercel.app").replace(/\/$/, "");
const BUNDLE_OLD = `${SITE}/assets/index-Dq4mN8vT.js`;
const BUNDLE_NEW = `${SITE}/assets/index-B7xQk2Lp.js`;

const UA = {
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0",
  safariMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; SM-A256B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
};
const DESKTOP = [UA.chrome, UA.chrome, UA.chrome, UA.firefox, UA.edge, UA.safariMac];

let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const rid = () => Math.floor(rand() * 36 ** 8).toString(36).padStart(8, "0") + "ab12";
const visitor = (n: number) => `v-${String(1 + Math.floor(rand() * n)).padStart(4, "0")}`;
const ref = () => `K-${rid().slice(0, 5).toUpperCase()}`;

function parisOffsetMin(t: number) {
  const s =
    new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "longOffset" })
      .formatToParts(new Date(t))
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT+01:00";
  const m = s.match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === "+" ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** Paris wall-clock time, `daysAgo` days before today. */
function paris(daysAgo: number, h: number, m: number, s = 0) {
  const [y, mo, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" })
    .format(new Date())
    .split("-")
    .map(Number);
  const guess = Date.UTC(y, mo - 1, d - daysAgo, h, m, s);
  return new Date(guess - parisOffsetMin(guess) * 60_000);
}
const iso = (d: Date) => d.toISOString();
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const past = (d: Date) => d.getTime() < Date.now();

const MODEL_URL = `${SITE}/models/nasa-webb.glb`;
const MODEL_MSG = `Could not load /models/nasa-webb.glb: fetch for "${MODEL_URL}" responded with 404: Not Found`;
// Production build (Vite, minified): file names carry a content hash, functions are anonymous.
const MODEL_STACK = `Error: ${MODEL_MSG}
    at ${BUNDLE_NEW}:4211:18733
    at onError (${BUNDLE_NEW}:3902:9127)
    at ${BUNDLE_NEW}:3871:4410`;

const CHUNK_STACK = `TypeError: Failed to fetch dynamically imported module: ${SITE}/assets/ImmersiveMuseum-Cq81vZ0e.js
    at ${BUNDLE_OLD}:1:1288`;

const AUDIO_MSG =
  "The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.";
const AUDIO_STACK = `NotAllowedError: ${AUDIO_MSG}
resume@${BUNDLE_OLD}:3311:20155
startAmbience@${BUNDLE_OLD}:3311:21740`;

const CANVAS_MSG = "Failed to execute 'toBlob' on 'HTMLCanvasElement': Tainted canvases may not be exported.";
const CANVAS_STACK = `SecurityError: ${CANVAS_MSG}
    at ${BUNDLE_OLD}:3577:812
    at onClick (${BUNDLE_OLD}:3577:1904)`;

async function main() {
  console.log("☕ Nettoyage du comptoir...");
  await db.delete(events);
  await db.delete(issues);

  const batch: EventInput[] = [];

  // --- Normal traffic: one "Visite commencée" line per visit, on both releases ------------
  const visit = (t: Date, release: string, ua: string): EventInput => ({
    timestamp: iso(t),
    level: "info",
    source: "client",
    component: "Accueil",
    message: "Visite commencée",
    url: `${SITE}/`,
    route: "/",
    sessionId: rid(),
    userId: visitor(400),
    userAgent: ua,
    release,
    environment: "production",
    context: { langue: "fr-FR", webgl: ua !== UA.android || rand() > 0.3 },
  });
  for (let i = 0; i < 60; i++) {
    const daysAgo = i < 25 ? 2 : 1;
    const t = paris(daysAgo, 9 + Math.floor(rand() * 4), Math.floor(rand() * 60));
    batch.push(visit(t, OLD, pick([...DESKTOP, UA.iphone, UA.android])));
  }
  for (let i = 0; i < 70; i++) {
    const daysAgo = i < 50 ? 1 : 0;
    const t = paris(daysAgo, daysAgo ? 14 + Math.floor(rand() * 4) : 7 + Math.floor(rand() * 2), Math.floor(rand() * 60));
    if (past(t)) batch.push(visit(t, NEW, pick([...DESKTOP, UA.iphone, UA.android])));
  }
  batch.push({
    timestamp: iso(paris(1, 13, 50)),
    level: "info",
    source: "server",
    component: "déploiement",
    message: `Déploiement de la version ${NEW} : modèles 3D NASA recompressés (Draco), nasa-webb.glb renommé nasa-jwst.glb`,
    release: NEW,
    environment: "production",
    context: { fichiers: ["public/models/nasa-jwst.glb", "public/models/nasa-kepler.glb", "public/models/nasa-ingenuity.glb"] },
  });

  // --- THE incident: the 3D inspector crashes on "Le miroir d'or" (14:02 → 16:40) ---------------
  const minutes = [
    2, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18, 20, 21, 23, 25, 26, 28, 31, 33, 36, 38, 41, 47, 52, 58, 64, 71, 79, 86, 95,
    104, 112, 121, 133, 142, 151, 158,
  ];
  for (const [i, min] of minutes.entries()) {
    const at = plus(paris(1, 14, 0, 0), min * 60_000 + Math.floor(rand() * 50_000));
    const requestId = rid();
    const u = i < 12 ? `v-${String(900 + i)}` : `v-${String(900 + Math.floor(rand() * 12))}`;
    const ua = pick(DESKTOP);
    const ms = 40 + Math.floor(rand() * 60);
    const session = rid();
    const c0 = plus(at, -52_000);
    // 1. The web server answers 404 for the model (recorded by the SDK's fetch hook).
    batch.push({
      timestamp: iso(at),
      level: "warn",
      source: "client",
      component: "serveur web",
      errorType: "HTTP 404",
      message: "GET /models/nasa-webb.glb → 404 Not Found",
      url: MODEL_URL,
      route: "/#chronoscope",
      method: "GET",
      statusCode: 404,
      durationMs: ms,
      requestId,
      sessionId: session,
      userId: u,
      userAgent: ua,
      release: NEW,
      environment: "production",
    });
    // 2. useGLTF throws, SceneBoundary catches it and reports it with the component name.
    batch.push({
      timestamp: iso(plus(at, 180)),
      level: "error",
      source: "client",
      component: "Inspecteur 3D",
      errorType: "Error",
      message: MODEL_MSG,
      stack: MODEL_STACK,
      url: `${SITE}/#chronoscope`,
      route: "/#chronoscope",
      requestId,
      sessionId: session,
      userId: u,
      userAgent: ua,
      release: NEW,
      environment: "production",
      context: {
        ref: ref(),
        innovation: "INN-2021-002 · Le miroir d'or (télescope James Webb, 2021)",
        modele: "nasa-webb.glb",
        componentStack: "at NasaModel\nat Inspector\nat Suspense\nat SceneBoundary\nat ExhibitDialog\nat App",
      },
      breadcrumbs: [
        { t: iso(c0), type: "nav", message: "Ouverture de /" },
        { t: iso(plus(c0, 11_000)), type: "nav", message: "Navigation vers #chronoscope" },
        { t: iso(plus(c0, 19_000)), type: "click", message: "Clic sur « 2021 »", data: { composant: "Chronoscope" } },
        { t: iso(plus(c0, 31_000)), type: "click", message: "Clic sur « Voyager dans le temps »", data: { composant: "Chronoscope" } },
        { t: iso(plus(c0, 38_000)), type: "click", message: "Clic sur « Examiner l'objet et sa fiche »", data: { composant: "Chronoscope" } },
        { t: iso(plus(c0, 45_000)), type: "click", message: "Clic sur « Examiner l'objet en 3D »", data: { composant: "Fiche d'œuvre" } },
        {
          t: iso(at),
          type: "fetch",
          level: "warn",
          message: `GET /models/nasa-webb.glb → 404 (${ms} ms)`,
          data: { method: "GET", path: "/models/nasa-webb.glb", status: 404, ms, requestId },
        },
        {
          t: iso(plus(at, 170)),
          type: "console",
          level: "warn",
          message: `[MUSEUM 2046] Scène 3D désactivée, repli sans WebGL : Error: ${MODEL_MSG}`,
        },
      ],
    });
  }

  // --- Old browser tabs after the deployment: the lazy "Exploration immersive" chunk is gone ----
  // The whole page goes blank (no boundary around the lazy import): fatal.
  for (const [i, [h, m]] of [
    [13, 52],
    [13, 58],
    [14, 6],
    [14, 31],
  ].entries()) {
    const t = paris(1, h, m, Math.floor(rand() * 59));
    batch.push({
      timestamp: iso(t),
      level: "fatal",
      source: "client",
      component: "Exploration immersive",
      errorType: "TypeError",
      message: `Failed to fetch dynamically imported module: ${SITE}/assets/ImmersiveMuseum-Cq81vZ0e.js`,
      stack: CHUNK_STACK,
      url: `${SITE}/#fondations`,
      route: "/#fondations",
      sessionId: rid(),
      userId: visitor(400),
      userAgent: [UA.chrome, UA.firefox, UA.edge, UA.safariMac][i],
      release: OLD,
      environment: "production",
      context: { ref: ref(), ongletOuvertDepuis: "avant le déploiement de 13 h 50" },
      breadcrumbs: [
        { t: iso(plus(t, -40 * 60_000)), type: "nav", message: "Ouverture de /" },
        { t: iso(plus(t, -3_000)), type: "click", message: "Clic sur « Paramètres »", data: { composant: "Paramètres" } },
        { t: iso(plus(t, -1_000)), type: "click", message: "Clic sur « Exploration immersive »", data: { composant: "Paramètres" } },
      ],
    });
  }

  // --- Slow textures, yesterday and today ------------------------------------------------
  for (let i = 0; i < 15; i++) {
    const daysAgo = i < 10 ? 1 : 0;
    const t = paris(daysAgo, 9 + Math.floor(rand() * 8), Math.floor(rand() * 60));
    if (!past(t)) continue;
    const ms = 5200 + Math.floor(rand() * 2400);
    batch.push({
      timestamp: iso(t),
      level: "warn",
      source: "client",
      component: "serveur web",
      message: `Chargement lent : /textures/marble_albedo_4k.jpg (${(ms / 1000).toFixed(1)} s)`,
      url: `${SITE}/textures/marble_albedo_4k.jpg`,
      route: "/#fondations",
      durationMs: ms,
      sessionId: rid(),
      userId: visitor(400),
      userAgent: pick([UA.android, UA.iphone, UA.chrome]),
      release: daysAgo ? OLD : NEW,
      environment: "production",
      context: { octets: 7_340_000, type: "img", seuilMs: 5000 },
    });
  }

  // --- Safari only: the ambient sound cannot start without a tap ------------------------
  for (let i = 0; i < 6; i++) {
    const t = paris(1, 10 + i, Math.floor(rand() * 60));
    batch.push({
      timestamp: iso(t),
      level: "error",
      source: "client",
      component: "Ambiance sonore",
      errorType: "NotAllowedError",
      message: AUDIO_MSG,
      stack: AUDIO_STACK,
      url: `${SITE}/`,
      route: "/",
      sessionId: rid(),
      userId: `v-0${20 + (i % 3)}`,
      userAgent: UA.iphone,
      release: OLD,
      environment: "production",
      context: { ref: ref(), unhandledRejection: true },
      breadcrumbs: [
        { t: iso(plus(t, -8_000)), type: "nav", message: "Ouverture de /" },
        { t: iso(plus(t, -1_000)), type: "nav", message: "Navigation vers #seuil" },
      ],
    });
  }

  // --- Android: the GPU drops the immersive 3D scene ----------------------------------------
  for (let i = 0; i < 5; i++) {
    const t = paris(i < 2 ? 2 : 1, 17 + i, 10 + Math.floor(rand() * 45));
    batch.push({
      timestamp: iso(t),
      level: "error",
      source: "client",
      component: "Exploration immersive",
      errorType: "WebGLContextLost",
      message: "Contexte WebGL perdu : la carte graphique a interrompu la scène 3D",
      url: `${SITE}/#cabinet`,
      route: "/#cabinet",
      sessionId: rid(),
      userId: visitor(400),
      userAgent: UA.android,
      release: i < 2 ? OLD : NEW,
      environment: "production",
      context: { ref: ref(), memoire: 4, coeurs: 8 },
      breadcrumbs: [
        { t: iso(plus(t, -90_000)), type: "nav", message: "Ouverture de /" },
        { t: iso(plus(t, -60_000)), type: "click", message: "Clic sur « Exploration immersive »", data: { composant: "Paramètres" } },
        { t: iso(plus(t, -20_000)), type: "nav", message: "Navigation vers #cabinet" },
      ],
    });
  }

  // --- Kafé's own database: yesterday's 4 a.m. purge hit the statement timeout ------------------
  const purge = paris(1, 4, 0, 12);
  batch.push({
    timestamp: iso(purge),
    level: "error",
    source: "database",
    component: "api/kafe/cron/retention",
    errorType: "PostgresError",
    message: "canceling statement due to statement timeout",
    stack: `PostgresError: canceling statement due to statement timeout
    at ErrorResponse (/var/task/node_modules/postgres/src/connection.js:794:26)
    at applyRetention (/var/task/src/lib/kafe/queries.ts:335:16)
    at async GET (/var/task/src/app/api/kafe/cron/retention/route.ts:12:18)`,
    route: "/api/kafe/cron/retention",
    method: "GET",
    statusCode: 500,
    durationMs: 30_004,
    requestId: rid(),
    release: OLD,
    environment: "production",
    context: {
      sqlstate: "57014",
      famille: "requête interrompue (délai, arrêt)",
      table: "events",
      requete: 'delete from "events" where ("events"."level" in ($1, $2) and "events"."created_at" < $3) returning "id"',
    },
  });
  for (const d of [2, 0]) {
    const t = paris(d, 4, 0, 9);
    if (!past(t)) continue;
    batch.push({
      timestamp: iso(t),
      level: "info",
      source: "server",
      component: "api/kafe/cron/retention",
      message: "Rétention appliquée",
      route: "/api/kafe/cron/retention",
      method: "GET",
      statusCode: 200,
      durationMs: 840,
      requestId: rid(),
      release: OLD,
      environment: "production",
      context: { deletedLogs: 212, deletedEvents: 37, deletedIssues: 2 },
    });
  }

  // --- An old React warning, already diagnosed ------------------------------------------
  for (let i = 0; i < 5; i++) {
    batch.push({
      timestamp: iso(paris(2, 11, 10 + i * 7)),
      level: "warn",
      source: "client",
      component: "Frise du présent",
      message: 'Each child in a list should have a unique "key" prop.',
      url: `${SITE}/#present`,
      route: "/#present",
      userId: visitor(400),
      userAgent: DESKTOP[i % DESKTOP.length],
      release: OLD,
      environment: "production",
    });
  }

  // Store by chunks.
  batch.sort((a, b) => Date.parse(a.timestamp!) - Date.parse(b.timestamp!));
  for (let i = 0; i < batch.length; i += 50) {
    await ingestEvents(batch.slice(i, i + 50), { allowPastTimestamps: true });
  }

  // Mark the React warning as diagnosed (feeds the time-to-diagnosis KPI).
  await db
    .update(issues)
    .set({
      status: "diagnosed",
      timeToDiagnosisS: 142,
      diagnosedTempC: 66,
      notes: "Ajouter key={innovation.id} dans src/features/timeline/PresentLine.tsx.",
    })
    .where(eq(issues.component, "Frise du présent"));

  // --- A regression: the guestbook card export was fixed 3 days ago, back this morning ------
  const card: EventInput = {
    level: "error",
    source: "client",
    component: "Livre d'or",
    errorType: "SecurityError",
    message: CANVAS_MSG,
    stack: CANVAS_STACK,
    url: `${SITE}/#livre-dor`,
    route: "/#livre-dor",
    userAgent: UA.chrome,
    release: OLD,
    environment: "production",
    breadcrumbs: [{ t: iso(paris(3, 9, 4)), type: "click", message: "Clic sur « Télécharger ma carte »", data: { composant: "Livre d'or" } }],
  };
  await ingestEvents(
    [3, 3, 3, 3].map((d, i) => ({
      ...card,
      timestamp: iso(paris(d, 9, 5 + i * 11)),
      userId: visitor(400),
      userAgent: [UA.chrome, UA.firefox, UA.safariMac, UA.edge][i],
      context: { ref: ref() },
    })),
    { allowPastTimestamps: true },
  );
  await db
    .update(issues)
    .set({ status: "resolved", resolvedAt: paris(3, 15, 0), notes: "Image de fond servie avec crossOrigin=\"anonymous\"." })
    .where(eq(issues.component, "Livre d'or"));
  const morning = paris(0, 7, 42);
  if (past(morning)) {
    await ingestEvents([{ ...card, timestamp: iso(morning), userId: visitor(400), release: NEW, context: { ref: ref() } }], {
      allowPastTimestamps: true,
    });
  }

  const [{ n }] = await pg`select count(*)::int as n from events`;
  const [{ m }] = await pg`select count(*)::int as m from issues`;
  console.log(`✅ ${n} événements, ${m} problèmes. Le café est servi.`);
  await pg.end();
}

main().catch(async (e) => {
  console.error(e);
  await pg.end();
  process.exit(1);
});

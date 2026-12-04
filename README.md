# Kafé · le comptoir des logs

> **Défi « Un café, deux sucres, trois erreurs dans les logs »** (Campus La Futaie, thème Exploitation).
> 10 h 30, l'admin arrive, pose son café : « Des utilisateurs ont dit que ça a planté hier. »
> Pas d'heure, pas de capture d'écran, le collègue est en RTT. **Kafé lui donne la cause avant que le café refroidisse.**

Kafé is the error-tracking system built for **MUSEUM 2046**, our app for the general subject of La Nuit de l'Info 2026 (*le musée des réussites de l'Humanité, 2006 → 2046*). It **records** errors at three levels (visitor's browser, server, database), lets the admin **find** them from a vague sentence (« hier après-midi »), and **helps understand the cause** with automatic hints, the visitor's last actions, and the events tied to the same request.

Two repositories:

| Repo | Role |
| --- | --- |
| **This repo (Kafé)**, the défi's side project | Intake API, Postgres storage, admin console `/kafe`, the browser SDK `sdk/kafe-browser.ts` |
| **MUSEUM 2046** (general subject, Vite + React + Three.js) | Loads the SDK and reports its errors to Kafé. See [Plug Kafé into MUSEUM 2046](#plug-kafé-into-museum-2046) |

## Pour le jury (résumé en français)

- **Démo** : https://kafe-chi.vercel.app/kafe (mot de passe fourni dans le tableau de rendu). L'application surveillée : https://ni-2026-dp.vercel.app
- **Voir une erreur arriver** : ouvrir https://ni-2026-dp.vercel.app/?kafe=test, puis la console Kafé (en quelques secondes : date, heure, composant, message, actions du visiteur). Ou, dans Kafé : Salle des machines → « Tester la chaîne » (erreur SQL, base de données, API, requête lente).
- **Retrouver une erreur** : Ctrl+K et la phrase de l'admin, par exemple « ça a planté hier après-midi », ou le code `K-XXXXX` montré au visiteur.
- **Installer** : section *Quick start* ci-dessous (Node 20, Docker pour Postgres, `npm run db:push`, `npm run dev`). **Configurer** : `.env.example` (mot de passe, clé publique, origines autorisées). **Déployer** : section *Deploy*.
- **Ce qui a été ajouté au musée** (fichiers, lignes, rôle) : [docs/INTEGRATION-MUSEE.md](docs/INTEGRATION-MUSEE.md). Côté Kafé : tableau *Where each error is recorded* ci-dessous.

## Live demo

- Console: **https://kafe-chi.vercel.app/kafe** (login: password given with the défi submission)
- Health: https://kafe-chi.vercel.app/api/health
- Hosting: Vercel (functions in Washington, `iad1`) + Neon Postgres (`us-east-1`), retention cron daily at 4 h
- The live database holds **only real errors** sent by MUSEUM 2046 (no demo data). To see something arrive: Salle des machines → « Tester la chaîne », or open the museum with `?kafe=test`. Locally, `npm run db:seed` loads the "yesterday's incident" demo described below.

## What the jury will see

| Défi requirement | In Kafé |
| --- | --- |
| Record errors at several levels | **Browser** (museum): JS errors, unhandled promises, React/3D crashes, lost WebGL contexts. **Web server / API**: every HTTP response ≥ 400 (a missing 3D model, a texture), resources that fail or take > 5 s. **Server**: `withKafe()` on API routes, `onRequestError` for Server Components. **Database**: failed SQL queries with their SQLSTATE code, table and query text |
| Find the errors of the last days | Ctrl+K understands French: « ça a planté hier », « inspecteur hier vers 14h », a visitor's incident code `K-XXXXX`, a request ID. Default view: last 48 h, histogram, filters |
| Date, time, component, useful message | Each problem shows first/last time (Paris time), the component (`Inspecteur 3D`, `Livre d'or`, `serveur web`, `api/kafe/cron/retention`…), its level, the message and stack trace. Occurrences are grouped into one *commande* per distinct problem |
| Understand the cause | Cause hints (« causée par une réponse HTTP 404 », « apparue 13 min après la version a1b2c3d », « 100 % sur Safari mobile », « onglet ouvert avant un déploiement », « erreur SQL 57014 »…), the visitor's actions before the crash, events linked by request ID |
| Intervene or hand off | Status workflow, notes, *Bon de commande* (Markdown report, GitHub issue, share link) |
| Exploitation | `/api/health`, Discord alerts (new fatal, 20 in 5 min), 7/30-day retention cron, scrubbing of secrets and personal data, on-call runbook, **Tester la chaîne** (triggers a real error at each level) |
| **The hot cup** | The admin's coffee cools from 75 °C while they investigate. Diagnose above 60 °C: *« Servi chaud, c'est gagné ! »* Average time to diagnosis is a KPI |

## Quick start (5 minutes)

```bash
npm install
cp .env.example .env.local        # default console password: cafe-chaud
docker compose up -d              # Postgres 17 on port 5433
npm run db:push                   # create tables
npm run db:seed                   # recreate "yesterday's" incident in the museum
npm run dev
```

- Console: http://localhost:3000/kafe (password `cafe-chaud`). `/` redirects there.
- Museum: run MUSEUM 2046 with `VITE_KAFE_URL=http://localhost:3000/api/kafe/ingest` (see below). Its errors then show up in the console within 2 seconds.

## 3-minute demo script

The seed replays this story, always "yesterday": release `a1b2c3d`, deployed at 13:50, renamed the James Webb 3D model (`nasa-webb.glb` → `nasa-jwst.glb`), but the collection entry *Le miroir d'or* (INN-2021-002) still points to the old file.

1. Open `/kafe`. The cup starts at 75 °C. Read the défi line aloud.
2. **Ctrl+K**, type « ça a planté hier après-midi ». The histogram shows the 14 h spike; at the top: `Could not load /models/nasa-webb.glb` in **Inspecteur 3D**, 37 occurrences, 12 visitors.
3. Open it. Hints: **caused by an HTTP 404 from the web server**, **preceded by a failed network request**, **appeared 13 min after release `a1b2c3d`**.
4. *Fil d'actions*: Chronoscope → 2021 → « Examiner l'objet et sa fiche » → « Examiner l'objet en 3D » → `GET /models/nasa-webb.glb → 404` → the 3D view falls back to the illustration, with an incident code. *Logs liés*: the 404, same request ID. Cause: the model file was renamed, the collection was not updated.
5. Click **Diagnostiqué**: « Servi chaud, c'est gagné ! ». **Bon de commande** → copy, or create the GitHub issue for the 3D team.
6. Live proof: *Salle des machines* → **Tester la chaîne** → « Requête SQL en erreur ». It appears in the console at the *Base de données* level with SQLSTATE `42P01` and the query. Then « Erreur navigateur dans le musée » opens MUSEUM 2046 with `?kafe=test`: a real browser error arrives seconds later.
7. Finish on *Salle des machines*: health, alerts, retention, privacy, runbook.

Run `npm run db:seed` before each demo.

## Plug Kafé into MUSEUM 2046

The museum is a static Vite app; it only needs the SDK and three environment variables. Nothing is sent when `VITE_KAFE_URL` is empty, so the museum still builds and runs without Kafé.

1. **Copy the SDK**: `sdk/kafe-browser.ts` → `src/shared/lib/kafe.ts` in the museum (no dependency).
2. **Start it** in `src/main.tsx`, before rendering:
   ```ts
   import { initKafe } from "./shared/lib/kafe";
   initKafe({
     endpoint: import.meta.env.VITE_KAFE_URL,      // https://<kafe>/api/kafe/ingest
     key: import.meta.env.VITE_KAFE_KEY,           // = NEXT_PUBLIC_KAFE_KEY on the Kafé side
     release: import.meta.env.VITE_KAFE_RELEASE,   // Git commit of the museum build
     environment: import.meta.env.MODE,
     defaultComponent: "MUSEUM 2046",
   });
   ```
3. **Report React and 3D crashes with the component name**: in `src/shared/ui/SceneBoundary.tsx`, `componentDidCatch` calls `kafe.capture(error, { component: this.props.name })` and shows the returned `K-XXXXX` code in the fallback. A top-level boundary in `src/app/App.tsx` reports a blank page as `fatal`.
4. **Tag the rooms** so clicks are attributed: `<section data-kafe-component="Chronoscope">`, `"Livre d'or"`, `"Exploration immersive"`…
5. **Kafé side**: set `KAFE_ALLOWED_ORIGINS` to the museum's URL, and `NEXT_PUBLIC_MUSEUM_URL` for the console links.

The exact files and lines in the museum repo are listed in its `docs/KAFE.md` (branch `defi-kafe`). The 3D viewer opened from an exhibit had no error boundary: a missing model blanked the whole page. It now falls back to the illustration and shows an incident code.

## Where each error is recorded, and how it travels

| Level | File:line | Role |
| --- | --- | --- |
| Browser: code execution | `sdk/kafe-browser.ts:142` | `window` `error` listener (capture phase): uncaught errors, and `<img>`/`<script>` that fail to load (`onError`, line 255). If an error boundary reports the same error, the boundary's report (with the component name) wins |
| Browser: promises | `sdk/kafe-browser.ts:143` | `unhandledrejection` (e.g. Safari refusing to start audio) |
| Browser: 3D | `sdk/kafe-browser.ts:149` | `webglcontextlost`: the GPU dropped a scene |
| Browser: React crash | `sdk/kafe-browser.ts:184` | `kafe.capture()`, called by the museum's error boundaries; returns the `K-XXXXX` code |
| Web server / API | `sdk/kafe-browser.ts:303`, `:323` | `fetch` hook: request ID, breadcrumb, an event for every response ≥ 400, and for a file (model, texture) answered with an HTML page (missing file behind an SPA fallback) |
| Web server: slowness | `sdk/kafe-browser.ts:368` | `PerformanceObserver`: resources slower than 5 s |
| Transmission | `sdk/kafe-browser.ts:241` | Batches every 2 s, `text/plain` POST (no CORS preflight), `sendBeacon` when the tab closes |
| Intake | `src/app/api/kafe/ingest/route.ts:49` | Rate limit, size limit, Zod validation, public key, CORS (`:27`), other sites refused with 403 (`:58`); its own failures are captured (`:87`) |
| Storage | `src/lib/kafe/ingest.ts:58` | Scrubbing, fingerprint → grouping (`:75`), regressions, alerts (`:145`) |
| Server: API routes | `src/lib/kafe/server.ts:84` | `withKafe()`: request ID, timing, slow-request warnings, exception capture |
| Server: pages | `src/instrumentation.ts:6` | `onRequestError`: Server Components and server actions |
| Database | `src/lib/kafe/db-errors.ts:61`, `src/lib/kafe/server.ts:38` | Postgres errors (also when wrapped by Drizzle) are stored at the `database` level with SQLSTATE, table, constraint and query text, never the bound values |
| Self-test | `src/app/api/kafe/selftest/route.ts:14` | Real SQL error, unique violation, API TypeError, slow request |
| Tables | `src/db/schema.ts:42`, `:68` | `issues` (one row per distinct problem), `events` (every occurrence and log line) |

## Deploy (Vercel + Neon)

1. Push to GitHub, import the repo in Vercel.
2. Vercel → Storage → add **Neon** Postgres (sets `DATABASE_URL`; use the *pooled* URL).
3. Add env vars from `.env.example`: `KAFE_ADMIN_PASSWORD`, `KAFE_SALT`, `NEXT_PUBLIC_KAFE_KEY`, `KAFE_ALLOWED_ORIGINS` (museum URL), `NEXT_PUBLIC_MUSEUM_URL`; optional `DISCORD_WEBHOOK_URL`, `NEXT_PUBLIC_KAFE_GITHUB_REPO`, `CRON_SECRET`.
4. Locally, with the Neon URL in `.env.local`: `npm run db:push && npm run db:seed`.
5. Deploy. The retention cron in `vercel.json` runs daily at 4 h.
6. In the museum's deployment, set `VITE_KAFE_URL=https://<kafe>/api/kafe/ingest`, `VITE_KAFE_KEY`, `VITE_KAFE_RELEASE` (Vercel exposes the commit as `VERCEL_GIT_COMMIT_SHA`).

If Vercel or Neon is blocked on the school network: `docker compose up -d`, then `npm run build && npm start` on any machine.

## Architecture

```
MUSEUM 2046 (browser)                    Kafé
 sdk/kafe-browser.ts ──text/plain──> POST /api/kafe/ingest ─> scrub ─> fingerprint ─> Postgres (issues + events)
  errors, 404s, WebGL, slow files         (Zod, key, CORS, rate limit)            │            │
                                                                                   │            └─> Discord alert
 withKafe() / onRequestError ─────────────────────────────────────────────────────┤
  server + database errors (SQLSTATE, query)                                       └─> Console /kafe (search, hints, report)
```

| Path | Role |
| --- | --- |
| `sdk/kafe-browser.ts` | Standalone browser SDK for the museum (no dependency) |
| `src/lib/kafe/client.ts` | Same SDK, wired to Next.js, for Kafé's own console |
| `src/lib/kafe/server.ts`, `db-errors.ts` | `withKafe()`, `captureServerError()`, database error details |
| `src/lib/kafe/ingest.ts` | Validation, scrubbing, fingerprinting, grouping, regressions, alerts |
| `src/lib/kafe/hints.ts` | Rule-based cause hints |
| `src/lib/kafe/dates.ts` | French natural-language dates (« hier après-midi ») |
| `src/lib/kafe/queries.ts` | Issue list, histogram, KPIs, issue detail, health, retention |
| `src/app/kafe/` | Console: Comptoir, issue page, Salle des machines, login |
| `src/db/seed.ts` | Yesterday's incident in MUSEUM 2046 |

**Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Drizzle ORM, Postgres 17 / Neon, Zod, cmdk, Sonner, Lucide, chrono-node, ua-parser-js.

## Privacy (RGPD)

Secrets (`password`, `token`, `cookie`, `authorization`, card numbers…) become `[filtré]` before storage; emails are masked; SQL errors keep the query text but never its values; museum visitors get a random ID, stored only as a salted SHA-256 hash; no IP address is stored; logs are deleted after 7 days and errors after 30.

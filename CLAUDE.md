@AGENTS.md

# Kafé (Nuit de l'Info, défi La Futaie)

Error tracking for MUSEUM 2046 (the general-subject app, separate Vite repo `../NI-2026-DP`): browser SDK `sdk/kafe-browser.ts` (copied into the museum) → `/api/kafe/ingest` → Postgres → console `/kafe`. See README.md.

## Commands
- `docker compose up -d` (Postgres on 5433), `npm run db:push`, `npm run db:seed`, `npm run dev`
- Check before committing: `npx tsc --noEmit && npm run lint && npm run build`

## Rules
- Every new API route is wrapped: `export const POST = withKafe("api/<name>", async (req, ctx, kafe) => …)`.
- Every feature of the museum gets `data-kafe-component="<Name>"`, and its error boundary reports with `kafe.capture(err, { component: "<Name>" })`.
- `sdk/kafe-browser.ts` stays dependency-free (no Next, no `@/` imports): it is copied as-is into the museum.
- Errors have three levels (`source`): `client`, `server`, `database`. Database errors are detected by `src/lib/kafe/db-errors.ts`; never store bound SQL values.
- Handled errors use `kafe.capture(err, { component })` and show the returned `K-XXXXX` code to the user.
- UI text is in French. Use the design tokens from `src/app/globals.css` (`bg-surface`, `text-cream`, `text-muted`, `text-caramel`, `text-lvl-error`…), never raw hex in components.
- Fonts: `font-display` (Fraunces) for titles and numbers, `font-mono` (JetBrains Mono) for IDs, stacks, code.
- Next.js 16: middleware is `src/proxy.ts`; `params` and `searchParams` are Promises; read `node_modules/next/dist/docs/` before using an unfamiliar API.
- SQL aggregates with parameterised expressions: `groupBy(sql\`1\`)` (by position), otherwise Postgres rejects the GROUP BY.

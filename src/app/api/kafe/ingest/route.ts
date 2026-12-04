import { NextResponse, type NextRequest } from "next/server";
import { ingestBody } from "@/lib/kafe/schema";
import { ingestEvents } from "@/lib/kafe/ingest";
import { captureServerError } from "@/lib/kafe/server";

// Not wrapped in withKafe(): this route receives the errors itself. It captures its own failures below.

const MAX_BYTES = 64 * 1024;
const LIMIT_PER_MIN = 60;
const hits = new Map<string, { n: number; reset: number }>();

function rateLimited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  h.n++;
  return h.n > LIMIT_PER_MIN;
}

/**
 * The general-subject app (MUSEUM 2046) runs on another origin and posts its errors here.
 * KAFE_ALLOWED_ORIGINS = comma-separated list of origins; empty = any origin (the public key still applies).
 */
function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = (process.env.KAFE_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const allow = !origin ? undefined : !allowed.length ? "*" : allowed.includes(origin) ? origin : undefined;
  return allow
    ? {
        "access-control-allow-origin": allow,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
        vary: "origin",
      }
    : {};
}

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = corsHeaders(req);
  const reply = (body: unknown, status: number) => NextResponse.json(body, { status, headers });

  // CORS alone does not stop a "simple" text/plain POST from being processed: refuse other sites here.
  // Requests without an Origin header (scripts, server-to-server) still need the key below.
  const origin = req.headers.get("origin");
  const sameSite = origin === req.nextUrl.origin;
  if (origin && !sameSite && process.env.KAFE_ALLOWED_ORIGINS && !headers["access-control-allow-origin"]) {
    return reply({ error: "Origine non autorisée" }, 403);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (rateLimited(ip)) return reply({ error: "Trop de requêtes" }, 429);

  const text = await req.text();
  if (text.length > MAX_BYTES) return reply({ error: "Lot trop gros" }, 413);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return reply({ error: "JSON invalide" }, 400);
  }
  const parsed = ingestBody.safeParse(json);
  if (!parsed.success) return reply({ error: "Format invalide", details: parsed.error.issues.slice(0, 5) }, 400);

  const expected = process.env.NEXT_PUBLIC_KAFE_KEY;
  if (expected && parsed.data.key !== expected) return reply({ error: "Clé invalide" }, 401);

  try {
    const result = await ingestEvents(parsed.data.events, {
      baseUrl: req.nextUrl.origin,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });
    return reply(result, 202);
  } catch (err) {
    // Usually the database. Recorded at the "database" level if Postgres still answers, and always in the platform logs.
    await captureServerError(err, {
      component: "api/kafe/ingest",
      route: "/api/kafe/ingest",
      method: "POST",
      context: { evenementsPerdus: parsed.data.events.length },
    });
    return reply({ error: "Stockage indisponible" }, 503);
  }
}

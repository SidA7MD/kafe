import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { Level } from "@/db/schema";
import { describeDatabaseError } from "./db-errors";
import { ingestEvents } from "./ingest";
import { log } from "./log";
import type { EventInput } from "./schema";

export const REQUEST_ID_HEADER = "x-kafe-request-id";
const SLOW_MS = 2000;
const release = process.env.NEXT_PUBLIC_KAFE_RELEASE;
const environment = process.env.NEXT_PUBLIC_KAFE_ENV;

type Ctx = {
  requestId?: string;
  component?: string;
  route?: string;
  method?: string;
  url?: string;
  statusCode?: number;
  durationMs?: number;
  userAgent?: string;
  userId?: string;
  context?: Record<string, unknown>;
  level?: Level;
};

/** Stores one server-side event. Never throws. */
async function store(e: EventInput) {
  try {
    await ingestEvents([{ source: "server", release, environment, ...e }]);
  } catch (err) {
    log.error("kafe.store.failed", { error: String(err) });
  }
}

/** Captures an exception thrown on the server. Database errors are stored at the "database" level, with the SQL. */
export async function captureServerError(err: unknown, ctx: Ctx = {}) {
  const error = err instanceof Error ? err : new Error(String(err));
  const digest = (err as { digest?: string })?.digest;
  const db = describeDatabaseError(err);
  log.error(error.message, { requestId: ctx.requestId, component: ctx.component, route: ctx.route, sqlstate: db?.context.sqlstate });
  await store({
    source: db ? "database" : "server",
    level: ctx.level ?? "error",
    errorType: db?.errorType ?? error.name,
    message: db?.message ?? error.message,
    stack: error.stack,
    component: ctx.component,
    route: ctx.route,
    method: ctx.method,
    url: ctx.url,
    statusCode: ctx.statusCode ?? 500,
    durationMs: ctx.durationMs,
    requestId: ctx.requestId,
    userAgent: ctx.userAgent,
    userId: ctx.userId,
    context: {
      ...ctx.context,
      ...db?.context,
      ...(digest ? { digest } : {}),
      cause: error.cause && !db ? String(error.cause) : undefined,
    },
  });
}

/** Stores a structured log line (info/warn) tied to the current request. */
export async function serverLog(level: Level, message: string, ctx: Ctx = {}) {
  log[level === "fatal" ? "error" : level](message, { requestId: ctx.requestId, component: ctx.component });
  await store({ level, message, ...ctx, context: ctx.context });
}

export type KafeRequestTools = {
  requestId: string;
  log: (level: Level, message: string, context?: Record<string, unknown>) => Promise<void>;
};

type Handler<P> = (req: NextRequest, ctx: P, kafe: KafeRequestTools) => Promise<Response> | Response;

/**
 * Wraps a route handler: request ID, timing, slow-request warnings, and error capture.
 *   export const POST = withKafe("api/orders", async (req, ctx, kafe) => { ... })
 */
export function withKafe<P = unknown>(component: string, handler: Handler<P>) {
  return async (req: NextRequest, ctx: P) => {
    const started = performance.now();
    const requestId = req.headers.get(REQUEST_ID_HEADER) ?? randomUUID().slice(0, 12);
    const base: Ctx = {
      requestId,
      component,
      route: req.nextUrl.pathname,
      method: req.method,
      url: req.nextUrl.pathname + req.nextUrl.search,
      userAgent: req.headers.get("user-agent") ?? undefined,
      userId: req.headers.get("x-kafe-user") ?? undefined,
    };
    const tools: KafeRequestTools = {
      requestId,
      log: (level, message, context) => serverLog(level, message, { ...base, context }),
    };
    try {
      const res = await handler(req, ctx, tools);
      const durationMs = Math.round(performance.now() - started);
      if (durationMs > SLOW_MS) {
        await serverLog("warn", `Requête lente : ${req.method} ${req.nextUrl.pathname}`, {
          ...base,
          durationMs,
          statusCode: res.status,
          context: { seuilMs: SLOW_MS },
        });
      }
      res.headers.set(REQUEST_ID_HEADER, requestId);
      return res;
    } catch (err) {
      const durationMs = Math.round(performance.now() - started);
      const fatal = (err as { kafeLevel?: Level })?.kafeLevel === "fatal";
      await captureServerError(err, { ...base, durationMs, level: fatal ? "fatal" : "error" });
      return NextResponse.json(
        { error: "Erreur interne", requestId },
        { status: 500, headers: { [REQUEST_ID_HEADER]: requestId } },
      );
    }
  };
}

/** Marks an error as fatal for alerting. */
export function fatal(error: Error) {
  return Object.assign(error, { kafeLevel: "fatal" as const });
}

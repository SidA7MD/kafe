import { z } from "zod";

export const LEVELS = ["debug", "info", "warn", "error", "fatal"] as const;
export const STATUSES = ["new", "investigating", "diagnosed", "resolved", "ignored"] as const;

const breadcrumb = z.object({
  t: z.string(),
  type: z.enum(["click", "nav", "fetch", "console", "log", "input"]),
  message: z.string().max(500),
  level: z.enum(LEVELS).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

/** One event as sent by the browser SDK or produced on the server. */
export const eventInput = z.object({
  timestamp: z.string().optional(),
  level: z.enum(LEVELS),
  source: z.enum(["client", "server", "database"]).default("client"),
  component: z.string().max(120).optional(),
  message: z.string().max(4000),
  errorType: z.string().max(200).optional(),
  stack: z.string().max(20000).optional(),
  url: z.string().max(2000).optional(),
  route: z.string().max(500).optional(),
  method: z.string().max(10).optional(),
  statusCode: z.number().int().optional(),
  durationMs: z.number().int().optional(),
  requestId: z.string().max(100).optional(),
  sessionId: z.string().max(100).optional(),
  userId: z.string().max(200).optional(),
  release: z.string().max(100).optional(),
  environment: z.string().max(50).optional(),
  userAgent: z.string().max(1000).optional(),
  breadcrumbs: z.array(breadcrumb).max(50).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});

export type EventInput = z.input<typeof eventInput>;

export const ingestBody = z.object({
  key: z.string().optional(),
  events: z.array(eventInput).min(1).max(50),
});

export const LEVEL_RANK: Record<(typeof LEVELS)[number], number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  fatal: 4,
};

import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { UAParser } from "ua-parser-js";
import { db } from "@/db";
import { events, issues, type Issue } from "@/db/schema";
import { eventInput, LEVEL_RANK, type EventInput } from "./schema";
import { scrub, scrubText, scrubUrl } from "./scrub";
import { parseStack, topInAppFrame } from "./stack";
import { fingerprint } from "./fingerprint";
import { sendAlert } from "./alert";

const SPIKE_THRESHOLD = 20; // events in 5 minutes

export function hashUser(userId: string | undefined): string | undefined {
  if (!userId) return undefined;
  const salt = process.env.KAFE_SALT ?? "kafe";
  return createHash("sha256").update(`${salt}:${userId}`).digest("hex").slice(0, 16);
}

function deriveComponent(e: EventInput): string {
  if (e.component) return e.component;
  const path = e.route ?? (e.url ? safePath(e.url) : undefined);
  if (path?.startsWith("/api/")) return path.slice(1).split("/").slice(0, 3).join("/");
  if (path) return `page ${path.split("?")[0]}`;
  return "inconnu";
}

function safePath(url: string) {
  try {
    return new URL(url, "http://x").pathname;
  } catch {
    return url;
  }
}

function parseUa(ua: string | undefined) {
  if (!ua) return {};
  const r = new UAParser(ua).getResult();
  return {
    browser: r.browser.name ? `${r.browser.name} ${r.browser.major ?? ""}`.trim() : undefined,
    os: r.os.name ? `${r.os.name} ${r.os.version ?? ""}`.trim() : undefined,
    device: r.device.type ?? "desktop",
  };
}

function pickTimestamp(ts: string | undefined, allowPast: boolean): Date {
  const now = Date.now();
  const t = ts ? Date.parse(ts) : NaN;
  if (Number.isNaN(t)) return new Date(now);
  if (t > now + 60_000) return new Date(now); // clock in the future: ignore
  if (!allowPast && t < now - 24 * 3600_000) return new Date(now);
  return new Date(t);
}

export type IngestOptions = { allowPastTimestamps?: boolean; baseUrl?: string; userAgent?: string };

/** Validates, cleans, groups and stores events. Used by the HTTP route, server capture and the seed. */
export async function ingestEvents(raw: EventInput[], opts: IngestOptions = {}) {
  const touched = new Map<string, { issue: Issue; created: boolean }>();
  let accepted = 0;

  for (const input of raw) {
    const parsed = eventInput.safeParse(input);
    if (!parsed.success) continue;
    const e = parsed.data;
    const createdAt = pickTimestamp(e.timestamp, !!opts.allowPastTimestamps);
    const component = deriveComponent(e);
    const frames = parseStack(e.stack);
    const message = scrubText(e.message);
    const ua = parseUa(e.userAgent ?? opts.userAgent);
    const isProblem = LEVEL_RANK[e.level] >= LEVEL_RANK.warn;

    let issueId: string | null = null;
    if (isProblem) {
      const fp = fingerprint({ errorType: e.errorType, message, component, frames });
      const title = e.errorType ? `${e.errorType}: ${message}` : message;
      const [row] = await db
        .insert(issues)
        .values({
          fingerprint: fp,
          title: title.slice(0, 300),
          errorType: e.errorType,
          component,
          level: e.level,
          source: e.source,
          firstSeen: createdAt,
          lastSeen: createdAt,
          firstRelease: e.release,
          eventCount: 1,
        })
        .onConflictDoUpdate({
          target: issues.fingerprint,
          set: {
            lastSeen: sql`greatest(${issues.lastSeen}, excluded.last_seen)`,
            firstSeen: sql`least(${issues.firstSeen}, excluded.first_seen)`,
            eventCount: sql`${issues.eventCount} + 1`,
            // A resolved issue that happens again is a regression: back to "new".
            regressedAt: sql`case when ${issues.status} = 'resolved' then now() else ${issues.regressedAt} end`,
            status: sql`case when ${issues.status} = 'resolved' then 'new'::kafe_status else ${issues.status} end`,
          },
        })
        .returning();
      issueId = row.id;
      const created = row.eventCount === 1;
      const prev = touched.get(row.id);
      touched.set(row.id, { issue: row, created: prev?.created || created });
    }

    await db.insert(events).values({
      issueId,
      createdAt,
      level: e.level,
      source: e.source,
      component,
      message,
      errorType: e.errorType,
      stack: frames.length ? frames : null,
      url: scrubUrl(e.url),
      route: e.route,
      method: e.method,
      statusCode: e.statusCode,
      durationMs: e.durationMs,
      requestId: e.requestId,
      sessionId: e.sessionId,
      userHash: hashUser(e.userId),
      release: e.release,
      environment: e.environment,
      ...ua,
      breadcrumbs: e.breadcrumbs ? scrub(e.breadcrumbs).slice(-30) : null,
      context: e.context ? scrub(e.context) : null,
    });
    accepted++;
  }

  // Refresh impact numbers and fire alerts once per touched issue.
  for (const { issue, created } of touched.values()) {
    const [{ users }] = await db
      .select({ users: sql<number>`count(distinct ${events.userHash})::int` })
      .from(events)
      .where(eq(events.issueId, issue.id));
    await db.update(issues).set({ usersAffected: users }).where(eq(issues.id, issue.id));

    if (opts.allowPastTimestamps) continue; // seed: no alerts
    if (created && issue.level === "fatal") {
      await sendAlert(issue, "Nouvelle erreur fatale", opts.baseUrl);
      continue;
    }
    const [{ recent }] = await db
      .select({ recent: sql<number>`count(*)::int` })
      .from(events)
      .where(and(eq(events.issueId, issue.id), gte(events.createdAt, new Date(Date.now() - 5 * 60_000))));
    if (recent === SPIKE_THRESHOLD) await sendAlert(issue, `Pic : ${recent} occurrences en 5 min`, opts.baseUrl);
  }

  return { accepted, issues: [...touched.keys()] };
}

export { topInAppFrame };

import { and, desc, eq, gte, ilike, inArray, isNotNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { events, issues, type Issue, type KafeEvent, type Level, type Source, type Status } from "@/db/schema";
import { computeHints, type Hint } from "./hints";

export type Filters = {
  q?: string;
  level?: Level;
  component?: string;
  status?: Status | "open" | "all";
  source?: Source;
  from: Date;
  to: Date;
  sort?: "impact" | "recent" | "count";
};

const HOUR = 3600_000;

/** Reads filters from the console URL. Default window: last 48 hours. */
export function filtersFromParams(p: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]?.[0] : (p[k] as string | undefined)) || undefined;
  const now = Date.now();
  const to = one("to") ? new Date(one("to")!) : new Date(now);
  const from = one("from") ? new Date(one("from")!) : new Date(to.getTime() - 48 * HOUR);
  return {
    q: one("q")?.trim(),
    level: one("level") as Level | undefined,
    component: one("component"),
    status: (one("status") as Filters["status"]) ?? "open",
    source: one("source") as Filters["source"],
    from: Number.isNaN(from.getTime()) ? new Date(now - 48 * HOUR) : from,
    to: Number.isNaN(to.getTime()) ? new Date(now) : to,
    sort: (one("sort") as Filters["sort"]) ?? "impact",
  };
}

function eventConditions(f: Filters): SQL[] {
  const c: SQL[] = [gte(events.createdAt, f.from), lte(events.createdAt, f.to)];
  if (f.component) c.push(eq(events.component, f.component));
  if (f.source) c.push(eq(events.source, f.source));
  if (f.q) {
    for (const word of f.q.split(/\s+/).filter(Boolean).slice(0, 6)) {
      const like = `%${word}%`;
      c.push(
        or(
          ilike(events.message, like),
          ilike(events.component, like),
          ilike(events.errorType, like),
          ilike(events.url, like),
          ilike(events.browser, like),
          ilike(events.os, like),
          ilike(events.release, like),
          eq(events.requestId, word),
          eq(events.userHash, word),
          sql`${events.context}->>'ref' ilike ${word}`,
          sql`${events.id}::text = ${word}`,
        )!,
      );
    }
  }
  return c;
}

function issueConditions(f: Filters): SQL[] {
  const c: SQL[] = [];
  if (f.level) c.push(eq(issues.level, f.level));
  if (f.status === "open") c.push(inArray(issues.status, ["new", "investigating", "diagnosed"]));
  else if (f.status && f.status !== "all") c.push(eq(issues.status, f.status));
  else if (!f.status) c.push(ne(issues.status, "ignored"));
  return c;
}

export type IssueRow = Issue & { rangeCount: number; rangeUsers: number; rangeLast: Date; spark: number[] };

export async function listIssues(f: Filters): Promise<IssueRow[]> {
  const rangeCount = sql<number>`count(${events.id})::int`;
  const rangeLast = sql<Date>`max(${events.createdAt})`;
  const levelRank = sql`case ${issues.level} when 'fatal' then 4 when 'error' then 3 when 'warn' then 2 else 1 end`;
  const order =
    f.sort === "recent"
      ? [desc(rangeLast)]
      : f.sort === "count"
        ? [desc(rangeCount)]
        : [desc(sql`${rangeCount} * (1 + count(distinct ${events.userHash})) * ${levelRank}`), desc(rangeLast)];

  const rows = await db
    .select({
      issue: issues,
      rangeCount,
      rangeUsers: sql<number>`count(distinct ${events.userHash})::int`,
      rangeLast,
    })
    .from(issues)
    .innerJoin(events, eq(events.issueId, issues.id))
    .where(and(...eventConditions(f), ...issueConditions(f)))
    .groupBy(issues.id)
    .orderBy(...order)
    .limit(100);

  if (!rows.length) return [];

  // 24 buckets sparkline per issue over the selected window.
  const span = Math.max(1, f.to.getTime() - f.from.getTime());
  const bucket = sql<number>`least(23, floor(extract(epoch from (${events.createdAt} - ${f.from.toISOString()}::timestamptz)) * 1000 / ${span / 24}))::int`;
  const sparkRows = await db
    .select({ issueId: events.issueId, b: bucket, n: sql<number>`count(*)::int` })
    .from(events)
    .where(and(inArray(events.issueId, rows.map((r) => r.issue.id)), gte(events.createdAt, f.from), lte(events.createdAt, f.to)))
    .groupBy(events.issueId, sql`2`);
  const sparks = new Map<string, number[]>();
  for (const s of sparkRows) {
    const arr = sparks.get(s.issueId!) ?? Array(24).fill(0);
    arr[Math.max(0, s.b)] = s.n;
    sparks.set(s.issueId!, arr);
  }

  return rows.map((r) => ({
    ...r.issue,
    rangeCount: r.rangeCount,
    rangeUsers: r.rangeUsers,
    rangeLast: new Date(r.rangeLast),
    spark: sparks.get(r.issue.id) ?? Array(24).fill(0),
  }));
}

export type HistogramBucket = { t: string; errors: number; warns: number };

/** Problems per hour (or per day for long windows) over the filtered window. */
export async function getHistogram(f: Filters): Promise<{ buckets: HistogramBucket[]; unit: "hour" | "day" }> {
  const span = f.to.getTime() - f.from.getTime();
  const unit = span > 4 * 24 * HOUR ? "day" : "hour";
  const step = unit === "day" ? 24 * HOUR : HOUR;
  const trunc = sql<Date>`date_trunc(${sql.raw(`'${unit}'`)}, ${events.createdAt})`;
  const rows = await db
    .select({
      t: trunc,
      errors: sql<number>`count(*) filter (where ${events.level} in ('error','fatal'))::int`,
      warns: sql<number>`count(*) filter (where ${events.level} = 'warn')::int`,
    })
    .from(events)
    .innerJoin(issues, eq(events.issueId, issues.id))
    .where(and(...eventConditions(f), ...issueConditions(f)))
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  const byKey = new Map(rows.map((r) => [new Date(r.t).getTime(), r]));
  const start = Math.floor(f.from.getTime() / step) * step;
  const buckets: HistogramBucket[] = [];
  for (let t = start; t <= f.to.getTime(); t += step) {
    const r = byKey.get(t);
    buckets.push({ t: new Date(t).toISOString(), errors: r?.errors ?? 0, warns: r?.warns ?? 0 });
    if (buckets.length > 400) break;
  }
  return { buckets, unit };
}

export async function getKpis() {
  const since = new Date(Date.now() - 24 * HOUR);
  const [errors] = await db
    .select({
      n: sql<number>`count(*)::int`,
      users: sql<number>`count(distinct ${events.userHash})::int`,
    })
    .from(events)
    .where(and(gte(events.createdAt, since), inArray(events.level, ["error", "fatal"])));
  const [open] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(issues)
    .where(inArray(issues.status, ["new", "investigating"]));
  const [mttd] = await db
    .select({
      avg: sql<number | null>`avg(${issues.timeToDiagnosisS})::int`,
      served: sql<number>`count(*)::int`,
      hot: sql<number>`count(*) filter (where ${issues.diagnosedTempC} >= 60)::int`,
    })
    .from(issues)
    .where(isNotNull(issues.timeToDiagnosisS));
  return {
    errors24h: errors.n,
    users24h: errors.users,
    openIssues: open.n,
    mttdS: mttd.avg,
    served: mttd.served,
    servedHot: mttd.hot,
  };
}

export async function getComponents(): Promise<string[]> {
  const rows = await db.selectDistinct({ c: issues.component }).from(issues).orderBy(issues.component);
  return rows.map((r) => r.c);
}

type Count = { label: string; n: number };

async function breakdown(
  issueId: string,
  col: typeof events.browser | typeof events.os | typeof events.device | typeof events.release,
): Promise<Count[]> {
  const rows = await db
    .select({ label: col, n: sql<number>`count(*)::int` })
    .from(events)
    .where(eq(events.issueId, issueId))
    .groupBy(col)
    .orderBy(desc(sql`count(*)`))
    .limit(6);
  return rows.map((r) => ({ label: r.label ?? "inconnu", n: r.n }));
}

export type RelatedEvent = KafeEvent & { issueTitle: string | null };

export type IssueDetail = {
  issue: Issue;
  events: KafeEvent[];
  hourly: HistogramBucket[];
  browsers: Count[];
  os: Count[];
  devices: Count[];
  releases: Count[];
  related: RelatedEvent[];
  hints: Hint[];
};

export async function getIssueDetail(id: string): Promise<IssueDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [issue] = await db.select().from(issues).where(eq(issues.id, id));
  if (!issue) return null;

  const latest = await db
    .select()
    .from(events)
    .where(eq(events.issueId, id))
    .orderBy(desc(events.createdAt))
    .limit(60);

  const [browsers, os, devices, releases] = await Promise.all([
    breakdown(id, events.browser),
    breakdown(id, events.os),
    breakdown(id, events.device),
    breakdown(id, events.release),
  ]);

  // Hourly histogram over the issue lifetime (max 7 days back from last seen).
  const from = new Date(Math.max(issue.firstSeen.getTime(), issue.lastSeen.getTime() - 7 * 24 * HOUR) - HOUR);
  const to = issue.lastSeen.getTime() + HOUR;
  const buckets: { t: string }[] = [];
  for (let t = Math.floor(from.getTime() / HOUR) * HOUR; t <= to; t += HOUR) buckets.push({ t: new Date(t).toISOString() });
  const ownHourly = await db
    .select({ t: sql<Date>`date_trunc('hour', ${events.createdAt})`, n: sql<number>`count(*)::int` })
    .from(events)
    .where(and(eq(events.issueId, id), gte(events.createdAt, from)))
    .groupBy(sql`1`);
  const own = new Map(ownHourly.map((r) => [new Date(r.t).getTime(), r.n]));
  const hourly = buckets.map((b) => ({ t: b.t, errors: own.get(Date.parse(b.t)) ?? 0, warns: 0 }));

  // Everything that shares a request ID with this issue: server logs, the API error behind a client crash...
  const requestIds = [...new Set(latest.map((e) => e.requestId).filter(Boolean))] as string[];
  const related: RelatedEvent[] = requestIds.length
    ? (
        await db
          .select({ e: events, issueTitle: issues.title })
          .from(events)
          .leftJoin(issues, eq(events.issueId, issues.id))
          .where(
            and(
              inArray(events.requestId, requestIds.slice(0, 50)),
              or(ne(events.issueId, id), sql`${events.issueId} is null`),
            ),
          )
          .orderBy(desc(events.createdAt))
          .limit(40)
      ).map((r) => ({ ...r.e, issueTitle: r.issueTitle }))
    : [];

  // "Appeared with release X": when did X first show up, and were other versions running before it?
  let release: { name: string; liveSince: Date; previous: string[] } | undefined;
  if (issue.firstRelease) {
    const [first] = await db
      .select({ at: sql<Date | null>`min(${events.createdAt})` })
      .from(events)
      .where(eq(events.release, issue.firstRelease));
    if (first?.at) {
      const liveSince = new Date(first.at);
      const prev = await db
        .selectDistinct({ release: events.release })
        .from(events)
        .where(and(lt(events.createdAt, liveSince), isNotNull(events.release), ne(events.release, issue.firstRelease)))
        .limit(5);
      release = { name: issue.firstRelease, liveSince, previous: prev.map((r) => r.release!) };
    }
  }

  const hints = computeHints({ issue, events: latest, browsers, devices, releases, hourly, related, release });

  return { issue, events: latest, hourly, browsers, os, devices, releases, related, hints };
}

export async function getEvent(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(events).where(eq(events.id, id));
  return row ?? null;
}

export async function getHealth() {
  const started = performance.now();
  try {
    const [last] = await db.select({ t: events.createdAt }).from(events).orderBy(desc(events.createdAt)).limit(1);
    const [counts] = await db
      .select({ events: sql<number>`count(*)::int`, issues: sql<number>`(select count(*) from issues)::int` })
      .from(events);
    return {
      status: "ok" as const,
      database: "ok" as const,
      dbLatencyMs: Math.round(performance.now() - started),
      lastEventAt: last?.t?.toISOString() ?? null,
      totalEvents: counts.events,
      totalIssues: counts.issues,
      release: process.env.NEXT_PUBLIC_KAFE_RELEASE ?? "dev",
      environment: process.env.NEXT_PUBLIC_KAFE_ENV ?? "development",
      alerting: process.env.DISCORD_WEBHOOK_URL ? "discord" : "logs uniquement",
      checkedAt: new Date().toISOString(),
    };
  } catch (e) {
    return {
      status: "down" as const,
      database: "down" as const,
      error: String(e),
      release: process.env.NEXT_PUBLIC_KAFE_RELEASE ?? "dev",
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function applyRetention() {
  const now = Date.now();
  const logs = await db
    .delete(events)
    .where(and(inArray(events.level, ["debug", "info"]), lt(events.createdAt, new Date(now - 7 * 24 * HOUR))))
    .returning({ id: events.id });
  const problems = await db
    .delete(events)
    .where(lt(events.createdAt, new Date(now - 30 * 24 * HOUR)))
    .returning({ id: events.id });
  const orphans = await db
    .delete(issues)
    .where(sql`not exists (select 1 from ${events} where ${events.issueId} = ${issues.id})`)
    .returning({ id: issues.id });
  return { deletedLogs: logs.length, deletedEvents: problems.length, deletedIssues: orphans.length };
}

import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const levelEnum = pgEnum("kafe_level", ["debug", "info", "warn", "error", "fatal"]);
export const sourceEnum = pgEnum("kafe_source", ["client", "server", "database"]);
export const statusEnum = pgEnum("kafe_status", [
  "new",
  "investigating",
  "diagnosed",
  "resolved",
  "ignored",
]);

export type Level = (typeof levelEnum.enumValues)[number];
export type Source = (typeof sourceEnum.enumValues)[number];
export type Status = (typeof statusEnum.enumValues)[number];

export type StackFrame = {
  fn: string;
  file: string;
  line?: number;
  col?: number;
  inApp: boolean;
};

export type Breadcrumb = {
  t: string; // ISO timestamp
  type: "click" | "nav" | "fetch" | "console" | "log" | "input";
  message: string;
  level?: Level;
  data?: Record<string, unknown>;
};

export const issues = pgTable(
  "issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fingerprint: text("fingerprint").notNull().unique(),
    title: text("title").notNull(),
    errorType: text("error_type"),
    component: text("component").notNull(),
    level: levelEnum("level").notNull(),
    source: sourceEnum("source").notNull(),
    status: statusEnum("status").notNull().default("new"),
    firstSeen: timestamp("first_seen", { withTimezone: true }).notNull(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).notNull(),
    firstRelease: text("first_release"),
    eventCount: integer("event_count").notNull().default(0),
    usersAffected: integer("users_affected").notNull().default(0),
    notes: text("notes"),
    assignee: text("assignee"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    regressedAt: timestamp("regressed_at", { withTimezone: true }),
    timeToDiagnosisS: integer("time_to_diagnosis_s"),
    diagnosedTempC: integer("diagnosed_temp_c"),
  },
  (t) => [index("issues_last_seen_idx").on(t.lastSeen), index("issues_component_idx").on(t.component)],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    issueId: uuid("issue_id").references(() => issues.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    level: levelEnum("level").notNull(),
    source: sourceEnum("source").notNull(),
    component: text("component").notNull(),
    message: text("message").notNull(),
    errorType: text("error_type"),
    stack: jsonb("stack").$type<StackFrame[]>(),
    url: text("url"),
    route: text("route"),
    method: text("method"),
    statusCode: integer("status_code"),
    durationMs: integer("duration_ms"),
    requestId: text("request_id"),
    sessionId: text("session_id"),
    userHash: text("user_hash"),
    release: text("release"),
    environment: text("environment"),
    browser: text("browser"),
    os: text("os"),
    device: text("device"),
    breadcrumbs: jsonb("breadcrumbs").$type<Breadcrumb[]>(),
    context: jsonb("context").$type<Record<string, unknown>>(),
  },
  (t) => [
    index("events_created_at_idx").on(t.createdAt),
    index("events_issue_idx").on(t.issueId, t.createdAt),
    index("events_request_idx").on(t.requestId),
    index("events_component_idx").on(t.component),
  ],
);

export type Issue = typeof issues.$inferSelect;
export type KafeEvent = typeof events.$inferSelect;

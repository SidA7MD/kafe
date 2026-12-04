import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL manquant : copiez .env.example vers .env.local");

// Reuse one pool across hot reloads in dev.
const g = globalThis as unknown as { __kafeSql?: ReturnType<typeof postgres> };
const sql =
  g.__kafeSql ??
  postgres(url, {
    max: process.env.VERCEL ? 1 : 5,
    prepare: false, // required for Neon / pgBouncer pooled connections
    onnotice: () => {},
  });
if (process.env.NODE_ENV !== "production") g.__kafeSql = sql;

export const db = drizzle(sql, { schema });
export { sql as pg };

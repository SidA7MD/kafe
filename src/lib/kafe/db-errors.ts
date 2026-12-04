/**
 * Recognises database errors (Postgres, possibly wrapped by Drizzle) and extracts what the admin needs:
 * the SQLSTATE code, the table, the constraint and the query text. Bound values are never kept:
 * they may contain personal data.
 */
type PgLike = {
  name?: string;
  message?: string;
  code?: string;
  severity?: string;
  detail?: string;
  hint?: string;
  table_name?: string;
  column_name?: string;
  constraint_name?: string;
  query?: string;
};

// SQLSTATE classes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const SQLSTATE_CLASS: Record<string, string> = {
  "08": "connexion",
  "22": "donnée invalide",
  "23": "contrainte d'intégrité",
  "25": "transaction",
  "40": "transaction annulée (conflit, interblocage)",
  "42": "syntaxe SQL ou objet inexistant",
  "53": "ressources insuffisantes",
  "57": "requête interrompue (délai, arrêt)",
};

const CONNECTION_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "CONNECT_TIMEOUT", "CONNECTION_CLOSED"]);

function pgCause(err: unknown): PgLike | undefined {
  let cur: unknown = err;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const e = cur as PgLike & { cause?: unknown };
    if (e.name === "PostgresError" || (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code))) return e;
    if (typeof e.code === "string" && CONNECTION_CODES.has(e.code)) return e;
    cur = e.cause;
  }
  return undefined;
}

/** The SQL text Drizzle was running, if any (Drizzle wraps driver errors in DrizzleQueryError). */
function drizzleQuery(err: unknown): string | undefined {
  const e = err as { name?: string; query?: string };
  return typeof e?.query === "string" ? e.query : undefined;
}

export function isDatabaseError(err: unknown): boolean {
  return !!pgCause(err) || (err as { name?: string })?.name === "DrizzleQueryError";
}

export type DbErrorInfo = {
  errorType: string;
  message: string;
  context: Record<string, unknown>;
};

/** Turns a database error into a readable event. Returns undefined for any other error. */
export function describeDatabaseError(err: unknown): DbErrorInfo | undefined {
  if (!isDatabaseError(err)) return undefined;
  const pg = pgCause(err);
  const query = drizzleQuery(err) ?? pg?.query;
  const code = pg?.code;
  const family = code && /^[0-9A-Z]{5}$/.test(code) ? SQLSTATE_CLASS[code.slice(0, 2)] : code ? "connexion" : undefined;
  const message = pg?.message ?? (err as Error).message;
  return {
    errorType: pg?.name === "PostgresError" ? "PostgresError" : code && CONNECTION_CODES.has(code) ? "ConnectionError" : "DatabaseError",
    message,
    context: {
      sqlstate: code,
      famille: family,
      table: pg?.table_name,
      colonne: pg?.column_name,
      contrainte: pg?.constraint_name,
      detail: pg?.detail,
      piste: pg?.hint,
      requete: query ? query.replace(/\s+/g, " ").slice(0, 1000) : undefined,
    },
  };
}

import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { issues } from "@/db/schema";
import { withKafe } from "@/lib/kafe/server";

/**
 * "Tester la chaîne" (Salle des machines): triggers a REAL error at each server-side level,
 * so the jury can watch it arrive in the console. Protected by the console login (src/proxy.ts).
 */
const KINDS = ["sql", "contrainte", "serveur", "lent"] as const;
type Kind = (typeof KINDS)[number];

export const POST = withKafe("api/kafe/selftest", async (req, _ctx, kafe) => {
  const kind = req.nextUrl.searchParams.get("kind") as Kind | null;
  if (!kind || !KINDS.includes(kind)) return NextResponse.json({ error: "kind inconnu", kinds: KINDS }, { status: 400 });
  await kafe.log("info", `Test de la chaîne : ${kind}`, { kind });

  switch (kind) {
    case "sql":
      // A query on a table that does not exist: Postgres answers 42P01.
      await db.execute(sql`select titre from salles_du_musee where annee = ${2046}`);
      break;
    case "contrainte": {
      // Re-inserting an existing fingerprint without ON CONFLICT: unique violation 23505. Nothing is written.
      const [first] = await db.select({ fp: issues.fingerprint }).from(issues).limit(1);
      if (!first) return NextResponse.json({ error: "Base vide : lancez npm run db:seed" }, { status: 409 });
      const now = new Date();
      await db.insert(issues).values({ fingerprint: first.fp, title: "doublon", component: "test", level: "error", source: "database", firstSeen: now, lastSeen: now });
      break;
    }
    case "serveur": {
      const salle = undefined as unknown as { oeuvres: string[] };
      return NextResponse.json({ n: salle.oeuvres.length });
    }
    case "lent":
      await new Promise((r) => setTimeout(r, 2600));
      break;
  }
  return NextResponse.json({ ok: true, kind, requestId: kafe.requestId });
});

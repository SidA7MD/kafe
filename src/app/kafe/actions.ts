"use server";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { issues, type Status } from "@/db/schema";
import { STATUSES } from "@/lib/kafe/schema";
import { expectedToken, SESSION_COOKIE } from "@/lib/kafe/auth";

export async function setIssueStatus(id: string, status: Status, cup?: { elapsedS: number; temp: number }) {
  if (!STATUSES.includes(status)) throw new Error("Statut inconnu");
  const patch: Partial<typeof issues.$inferInsert> = { status };
  if (status === "diagnosed" && cup) {
    patch.timeToDiagnosisS = Math.max(0, Math.round(cup.elapsedS));
    patch.diagnosedTempC = Math.round(cup.temp);
  }
  if (status === "resolved") patch.resolvedAt = new Date();
  await db.update(issues).set(patch).where(eq(issues.id, id));
  revalidatePath("/kafe", "layout");
}

export async function saveNotes(id: string, notes: string, assignee: string) {
  await db
    .update(issues)
    .set({ notes: notes.slice(0, 5000) || null, assignee: assignee.slice(0, 100) || null })
    .where(eq(issues.id, id));
  revalidatePath(`/kafe/issues/${id}`);
}

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const token = await expectedToken();
  const next = String(form.get("next") || "/kafe");
  if (token) {
    const pwd = String(form.get("password") ?? "");
    const tried = await (async () => {
      const data = new TextEncoder().encode(`${pwd}:${process.env.KAFE_SALT ?? "kafe"}`);
      const buf = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
    })();
    if (tried !== token) return "Mot de passe incorrect. Le café reste derrière le comptoir.";
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  redirect(next.startsWith("/") ? next : "/kafe");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/kafe/login");
}

import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/kafe/Logo";

export const metadata: Metadata = { title: "Connexion" };

export default async function Login({ searchParams }: PageProps<"/kafe/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/kafe";
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card ticket w-full max-w-sm p-8">
        <Logo size={34} />
        <h1 className="mt-6 font-display text-3xl text-cream">Derrière le comptoir</h1>
        <p className="mt-1 text-sm text-muted">La console des erreurs est réservée à l&apos;équipe d&apos;exploitation.</p>
        <LoginForm next={next} />
      </div>
    </main>
  );
}

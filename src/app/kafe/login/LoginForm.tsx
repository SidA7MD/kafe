"use client";
import { useActionState } from "react";
import { login } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-6 space-y-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="password" className="eyebrow">
        Mot de passe
      </label>
      <input id="password" name="password" type="password" required autoFocus className="input" autoComplete="current-password" />
      {error && <p className="text-sm text-lvl-error">{error}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Préparation du café…" : "Entrer"}
      </button>
    </form>
  );
}

"use client";
import { useEffect } from "react";
import { kafe } from "@/lib/kafe/client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (!error.digest) kafe.capture(error, { component: "application", level: "fatal" });
  }, [error]);
  return (
    <html lang="fr">
      <body style={{ background: "#16110e", color: "#f3e9dc", fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center" }}>
          <h1>Le café a débordé.</h1>
          <p style={{ color: "#a8968a" }}>L&apos;équipe est prévenue.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px", borderRadius: 10, background: "#d9a066", border: 0 }}>
            Réessayer
          </button>
        </div>
      </body>
    </html>
  );
}

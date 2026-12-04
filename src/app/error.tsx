"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { kafe } from "@/lib/kafe/client";
import { SpillCard } from "@/lib/kafe/boundary";

// Route-level error screen. Server errors (with a digest) are already captured by instrumentation.ts.
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [code, setCode] = useState<string>("");
  useEffect(() => {
    if (error.digest) return;
    const t = setTimeout(() => setCode(kafe.capture(error, { component: "page" })), 0);
    return () => clearTimeout(t);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center gap-4 px-4">
      <SpillCard component="cette page" code={code || (error.digest ? `D-${error.digest.slice(0, 8)}` : undefined)} onRetry={reset} />
      <Link href="/" className="text-sm text-caramel hover:underline">
        ← Retour au comptoir
      </Link>
    </main>
  );
}

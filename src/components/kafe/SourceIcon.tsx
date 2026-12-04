import { Database, Globe, Server } from "lucide-react";
import type { Source } from "@/db/schema";

/** Browser, server or database: where the error was raised. */
export function SourceIcon({ source, size = 11 }: { source: Source; size?: number }) {
  if (source === "client") return <Globe size={size} aria-label="Navigateur" />;
  if (source === "database") return <Database size={size} aria-label="Base de données" />;
  return <Server size={size} aria-label="Serveur" />;
}

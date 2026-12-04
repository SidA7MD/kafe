import { createHash } from "node:crypto";
import type { StackFrame } from "@/db/schema";
import { topInAppFrame } from "./stack";

/** Removes the parts of a message that change between occurrences of the same bug. */
export function normalizeMessage(message: string): string {
  return message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\b[0-9a-f]{12,}\b/gi, "<hex>")
    .replace(/(["'`]).*?\1/g, "<str>")
    .replace(/\d+(\.\d+)?/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function fingerprint(input: {
  errorType?: string | null;
  message: string;
  component: string;
  frames: StackFrame[];
}): string {
  const top = topInAppFrame(input.frames);
  // Bundled file names carry content hashes; keep only the meaningful tail.
  // Vite: assets/index-B7xQk2Lp.js; Next/webpack: chunks/412.8d1e.js.
  const file = top?.file.replace(/-[A-Za-z0-9_]{8}(?=\.m?js)/g, "").replace(/[_.-][0-9a-f]{6,}/gi, "");
  const where = top ? `${file}:${top.fn}` : input.component;
  const key = [input.errorType ?? "", normalizeMessage(input.message), where].join("|");
  return createHash("sha1").update(key).digest("hex");
}

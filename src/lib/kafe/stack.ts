import type { StackFrame } from "@/db/schema";

// V8:      "    at fn (file:line:col)"  or  "    at file:line:col"
const V8 = /^\s*at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?\s*$/;
// Firefox / Safari: "fn@file:line:col"
const GECKO = /^\s*(.*?)@(.*?):(\d+):(\d+)\s*$/;

function cleanFile(file: string): string {
  return file
    .replace(/^webpack-internal:\/\/\/(\(.*?\)\/)?/, "")
    .replace(/^file:\/\//, "")
    .replace(/^https?:\/\/[^/]+/, "")
    .replace(/\?.*$/, "");
}

function isInApp(file: string): boolean {
  if (/node_modules|node:|next\/dist|react-dom|<anonymous>|native/.test(file)) return false;
  return /src[\/]|app[\/]|_next\/static\/chunks\/(app|src)|\[project\]/.test(file) || !file.includes("/_next/");
}

export function parseStack(stack: string | undefined): StackFrame[] {
  if (!stack) return [];
  const frames: StackFrame[] = [];
  for (const raw of stack.split("\n").slice(0, 60)) {
    const m = raw.match(V8) ?? raw.match(GECKO);
    if (!m) continue;
    const file = cleanFile((m[2] ?? "").replace(/^async /, ""));
    if (!file) continue;
    frames.push({
      fn: (m[1] || "<anonyme>").replace(/^async /, "").trim() || "<anonyme>",
      file,
      line: Number(m[3]),
      col: Number(m[4]),
      inApp: isInApp(file),
    });
  }
  return frames;
}

export function topInAppFrame(frames: StackFrame[]): StackFrame | undefined {
  return frames.find((f) => f.inApp) ?? frames[0];
}

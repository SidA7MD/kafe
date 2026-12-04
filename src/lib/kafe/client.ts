"use client";
/**
 * Kafé browser SDK.
 * Captures uncaught errors, unhandled promise rejections, React crashes (via KafeErrorBoundary)
 * and keeps a trail of the last user actions (breadcrumbs) attached to every error.
 */
import type { Breadcrumb, Level } from "@/db/schema";
import type { EventInput } from "./schema";

const ENDPOINT = "/api/kafe/ingest";
const REQUEST_ID_HEADER = "x-kafe-request-id";
const MAX_CRUMBS = 30;
const FLUSH_MS = 2000;
const FLUSH_SIZE = 10;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

type CaptureOptions = {
  component?: string;
  level?: Level;
  context?: Record<string, unknown>;
  requestId?: string;
};

function shortId(len = 12) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => ALPHABET[b % 32]).join("");
}

function safeJson(v: unknown) {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

class KafeClient {
  private queue: EventInput[] = [];
  private crumbs: Breadcrumb[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private recent = new Map<string, number>();
  private started = false;
  private userId: string | undefined;
  private lastClickComponent: { name: string; at: number } | null = null;
  private lastFailedRequest: { id: string; at: number } | null = null;
  private originalFetch: typeof fetch = (...a) => fetch(...a);
  sessionId = "";

  init() {
    if (this.started || typeof window === "undefined") return;
    this.started = true;

    let sid = sessionStorage.getItem("kafe:sid");
    if (!sid) {
      sid = shortId(10);
      sessionStorage.setItem("kafe:sid", sid);
    }
    this.sessionId = sid;
    this.userId = localStorage.getItem("kafe:user") ?? undefined;

    window.addEventListener("error", (ev) => {
      if (ev.error) this.capture(ev.error);
      else if (ev.message) this.capture(new Error(ev.message));
    });
    window.addEventListener("unhandledrejection", (ev) => {
      const r = ev.reason;
      const err = r instanceof Error ? r : new Error(typeof r === "string" ? r : safeJson(r));
      if (!(r instanceof Error)) err.name = "UnhandledRejection";
      this.capture(err, { context: { unhandledRejection: true } });
    });
    document.addEventListener("click", (ev) => this.onClick(ev), true);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.flush(true);
    });
    this.patchFetch();
    this.patchConsole();
    this.breadcrumb({ type: "nav", message: `Ouverture de ${location.pathname}` });
  }

  setUser(id: string | undefined) {
    this.userId = id;
    if (id) localStorage.setItem("kafe:user", id);
    else localStorage.removeItem("kafe:user");
  }

  breadcrumb(b: Omit<Breadcrumb, "t">) {
    this.crumbs.push({ t: new Date().toISOString(), ...b });
    if (this.crumbs.length > MAX_CRUMBS) this.crumbs.shift();
  }

  /** Records an error. Returns the incident reference shown to the user (e.g. K-7F3AQ). */
  capture(error: unknown, opts: CaptureOptions = {}): string {
    const err = error instanceof Error ? error : new Error(String(error));
    const key = `${err.name}:${err.message}`;
    const now = Date.now();
    if (now - (this.recent.get(key) ?? 0) < 1000) return "";
    this.recent.set(key, now);

    const ref = `K-${shortId(5).toUpperCase()}`;
    const component =
      opts.component ??
      (this.lastClickComponent && now - this.lastClickComponent.at < 5000 ? this.lastClickComponent.name : undefined);
    const requestId =
      opts.requestId ??
      (this.lastFailedRequest && now - this.lastFailedRequest.at < 5000 ? this.lastFailedRequest.id : undefined);

    this.push({
      level: opts.level ?? "error",
      errorType: err.name,
      message: err.message || "Erreur sans message",
      stack: err.stack,
      component,
      requestId,
      context: { ref, ...opts.context },
    });
    return ref;
  }

  /** Structured log from the browser (info logs are stored but never grouped into issues). */
  log(level: Level, message: string, opts: Omit<CaptureOptions, "level"> = {}) {
    this.push({ level, message, component: opts.component, context: opts.context });
  }

  private push(e: Partial<EventInput> & Pick<EventInput, "level" | "message">) {
    this.queue.push({
      timestamp: new Date().toISOString(),
      source: "client",
      url: location.href,
      route: location.pathname,
      sessionId: this.sessionId,
      userId: this.userId,
      userAgent: navigator.userAgent,
      release: process.env.NEXT_PUBLIC_KAFE_RELEASE,
      environment: process.env.NEXT_PUBLIC_KAFE_ENV,
      breadcrumbs: [...this.crumbs],
      ...e,
    } as EventInput);
    this.breadcrumb({
      type: "log",
      message: e.errorType ? `${e.errorType}: ${e.message}` : e.message,
      level: e.level,
    });
    if (this.queue.length >= FLUSH_SIZE) this.flush();
    else if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_MS);
  }

  flush(useBeacon = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    while (this.queue.length) {
      const body = JSON.stringify({ key: process.env.NEXT_PUBLIC_KAFE_KEY, events: this.queue.splice(0, 50) });
      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
        continue;
      }
      this.originalFetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  }

  private onClick(ev: MouseEvent) {
    const el =
      ev.target instanceof Element
        ? ev.target.closest("button, a, [role=button], input, select, [data-kafe-label]")
        : null;
    if (!el) return;
    // First visual line only: a button's title, not its description.
    const raw = el instanceof HTMLElement ? el.innerText : (el.textContent ?? "");
    const text = (raw.split("\n").find((l) => l.trim()) ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    const label =
      el.getAttribute("data-kafe-label") ?? el.getAttribute("aria-label") ?? (text || el.tagName.toLowerCase());
    const comp = el.closest("[data-kafe-component]")?.getAttribute("data-kafe-component");
    if (comp) this.lastClickComponent = { name: comp, at: Date.now() };
    this.breadcrumb({
      type: "click",
      message: `Clic sur « ${label} »`,
      data: comp ? { composant: comp } : undefined,
    });
  }

  private patchFetch() {
    const original = window.fetch.bind(window);
    this.originalFetch = original;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const abs = new URL(url, location.href);
      if (abs.origin !== location.origin || abs.pathname.startsWith("/api/kafe")) return original(input, init);

      const requestId = shortId(12);
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      headers.set(REQUEST_ID_HEADER, requestId);
      if (this.userId) headers.set("x-kafe-user", this.userId);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const started = performance.now();
      try {
        const res = await original(input, { ...init, headers });
        const ms = Math.round(performance.now() - started);
        if (res.status >= 500) this.lastFailedRequest = { id: requestId, at: Date.now() };
        this.breadcrumb({
          type: "fetch",
          message: `${method} ${abs.pathname} → ${res.status} (${ms} ms)`,
          level: res.status >= 500 ? "error" : res.status >= 400 ? "warn" : undefined,
          data: { method, path: abs.pathname, status: res.status, ms, requestId },
        });
        return res;
      } catch (e) {
        this.lastFailedRequest = { id: requestId, at: Date.now() };
        this.breadcrumb({
          type: "fetch",
          message: `${method} ${abs.pathname} → échec réseau`,
          level: "error",
          data: { method, path: abs.pathname, requestId },
        });
        throw e;
      }
    };
  }

  private patchConsole() {
    for (const level of ["warn", "error"] as const) {
      const original = console[level].bind(console);
      console[level] = (...args: unknown[]) => {
        const text = args
          .map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : safeJson(a)))
          .join(" ");
        this.breadcrumb({ type: "console", message: text.slice(0, 300), level });
        original(...args);
      };
    }
  }
}

export const kafe = new KafeClient();

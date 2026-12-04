/**
 * Kafé browser SDK, standalone: no dependency, no framework. Copy this file into the monitored app
 * (MUSEUM 2046: src/shared/lib/kafe.ts) and call initKafe() once, before rendering.
 *
 * What it records, and sends to Kafé's /api/kafe/ingest:
 *   - uncaught errors and unhandled promise rejections          (code execution, level "error")
 *   - React crashes, via kafe.capture() in an error boundary      (with the component name)
 *   - same-origin HTTP responses >= 400: API calls AND static files (3D models, textures)
 *     loaded with fetch, e.g. "GET /models/x.glb → 404"           (problems reported by the web server, "warn")
 *   - <img>/<script>/<link>/<video> that fail to load              ("warn")
 *   - lost WebGL contexts                                          ("error")
 *   - resources slower than 5 s                                    ("warn")
 * Every event carries the visitor's last 30 actions (clicks, navigation, requests, console warnings).
 * Nothing is sent if no endpoint is configured.
 */

type Level = "debug" | "info" | "warn" | "error" | "fatal";
type Crumb = {
  t: string;
  type: "click" | "nav" | "fetch" | "console" | "log" | "input";
  message: string;
  level?: Level;
  data?: Record<string, unknown>;
};
type KafeEvent = {
  timestamp: string;
  level: Level;
  source: "client";
  component?: string;
  message: string;
  errorType?: string;
  stack?: string;
  url?: string;
  route?: string;
  method?: string;
  statusCode?: number;
  durationMs?: number;
  requestId?: string;
  sessionId?: string;
  userId?: string;
  release?: string;
  environment?: string;
  userAgent?: string;
  breadcrumbs?: Crumb[];
  context?: Record<string, unknown>;
};

export type KafeConfig = {
  /** Full URL of Kafé's intake, e.g. https://kafe.example.app/api/kafe/ingest. Empty: the SDK stays off. */
  endpoint?: string;
  /** Must match NEXT_PUBLIC_KAFE_KEY on the Kafé side. */
  key?: string;
  /** Version of the monitored app (Git commit), shown in Kafé ("appeared after release X"). */
  release?: string;
  environment?: string;
  /** Component used when nothing more precise is known. */
  defaultComponent?: string;
};

export type CaptureOptions = {
  component?: string;
  level?: Level;
  context?: Record<string, unknown>;
  requestId?: string;
};

const REQUEST_ID_HEADER = "x-kafe-request-id";
const MAX_CRUMBS = 30;
const FLUSH_MS = 2000;
const MAX_EVENTS_PER_PAGE = 100; // a render loop that throws 60 times a second must not flood Kafé
const SLOW_RESOURCE_MS = 5000;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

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

function hasWebGL() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

function store(kind: "session" | "local") {
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return undefined; // private browsing, blocked storage
  }
}

class Kafe {
  private cfg: KafeConfig = {};
  private queue: KafeEvent[] = [];
  private crumbs: Crumb[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private recent = new Map<string, number>();
  private claimed = new Map<string, number>(); // errors already reported by an error boundary, with their component
  private sent = 0;
  private started = false;
  private lastClickComponent: { name: string; at: number } | null = null;
  private lastFailedRequest: { id: string; at: number } | null = null;
  private originalFetch: typeof fetch | null = null;
  sessionId = "";
  private visitorId = "";

  get enabled() {
    return this.started && !!this.cfg.endpoint;
  }

  init(cfg: KafeConfig) {
    if (this.started || typeof window === "undefined" || !cfg.endpoint) return;
    this.started = true;
    this.cfg = cfg;

    const ss = store("session");
    let sid = ss?.getItem("kafe:sid") ?? null;
    const newVisit = !sid;
    if (!sid) {
      sid = shortId(10);
      ss?.setItem("kafe:sid", sid);
    }
    this.sessionId = sid;
    // Random visitor ID (no account in the museum), hashed with a salt by Kafé before storage: counts "visitors affected".
    const ls = store("local");
    this.visitorId = ls?.getItem("kafe:visitor") ?? `v-${shortId(10)}`;
    ls?.setItem("kafe:visitor", this.visitorId);

    // Capture phase: also receives resource errors and webglcontextlost, which do not bubble.
    window.addEventListener("error", (ev) => this.onError(ev), true);
    window.addEventListener("unhandledrejection", (ev) => {
      const r = ev.reason;
      const err = r instanceof Error ? r : new Error(typeof r === "string" ? r : safeJson(r));
      if (!(r instanceof Error)) err.name = "UnhandledRejection";
      this.capture(err, { context: { unhandledRejection: true } });
    });
    document.addEventListener("webglcontextlost", (ev) => this.onContextLost(ev), true);
    document.addEventListener("click", (ev) => this.onClick(ev), true);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.flush(true);
    });
    window.addEventListener("hashchange", () => this.breadcrumb({ type: "nav", message: `Navigation vers ${location.hash || "/"}` }));
    window.addEventListener("popstate", () => this.breadcrumb({ type: "nav", message: `Retour vers ${location.pathname}${location.hash}` }));
    this.patchFetch();
    this.patchConsole();
    this.watchSlowResources();
    this.breadcrumb({ type: "nav", message: `Ouverture de ${location.pathname}${location.hash}` });
    if (newVisit) {
      // One info line per visit: the traffic baseline Kafé compares errors with (stored, never grouped into problems).
      this.log("info", "Visite commencée", {
        component: "Accueil",
        context: { langue: navigator.language, ecran: `${screen.width}×${screen.height}`, webgl: hasWebGL() },
      });
    }

    // Live proof for the jury: https://<app>/?kafe=test throws a real, uncaught error.
    if (new URLSearchParams(location.search).has("kafe")) {
      setTimeout(() => {
        const visit = undefined as unknown as { room: { name: string } };
        this.breadcrumb({ type: "log", message: "Test Kafé demandé par ?kafe=test" });
        void visit.room.name; // TypeError, caught by the window "error" handler like any real bug
      }, 1500);
    }
  }

  breadcrumb(b: Omit<Crumb, "t">) {
    this.crumbs.push({ t: new Date().toISOString(), ...b });
    if (this.crumbs.length > MAX_CRUMBS) this.crumbs.shift();
  }

  /** Records an error. Returns the incident code to show the visitor (e.g. K-7F3AQ), or "" when off or deduplicated. */
  capture(error: unknown, opts: CaptureOptions = {}): string {
    if (!this.enabled) return "";
    const err = error instanceof Error ? error : new Error(String(error));
    if (opts.component) this.claimed.set(`${err.name}:${err.message}`, Date.now());
    const ref = `K-${shortId(5).toUpperCase()}`;
    const now = Date.now();
    const requestId =
      opts.requestId ?? (this.lastFailedRequest && now - this.lastFailedRequest.at < 10_000 ? this.lastFailedRequest.id : undefined);
    const ok = this.push({
      level: opts.level ?? "error",
      errorType: err.name,
      message: err.message || "Erreur sans message",
      stack: err.stack,
      component: opts.component ?? this.guessComponent(now),
      requestId,
      context: { ref, ...opts.context },
    });
    return ok ? ref : "";
  }

  /** A structured log line (info logs are stored but never grouped into problems). */
  log(level: Level, message: string, opts: Omit<CaptureOptions, "level"> = {}) {
    if (!this.enabled) return;
    this.push({ level, message, component: opts.component ?? this.cfg.defaultComponent, context: opts.context });
  }

  private guessComponent(now: number) {
    return this.lastClickComponent && now - this.lastClickComponent.at < 5000 ? this.lastClickComponent.name : this.cfg.defaultComponent;
  }

  private push(e: Omit<KafeEvent, "timestamp" | "source">): boolean {
    const key = `${e.level}:${e.errorType ?? ""}:${e.message}`;
    const now = Date.now();
    if (now - (this.recent.get(key) ?? 0) < 2000) return false;
    this.recent.set(key, now);
    if (this.sent >= MAX_EVENTS_PER_PAGE) return false;
    this.sent++;

    this.queue.push({
      timestamp: new Date().toISOString(),
      source: "client",
      url: location.href,
      route: location.pathname + location.hash,
      sessionId: this.sessionId,
      userId: this.visitorId,
      userAgent: navigator.userAgent,
      release: this.cfg.release,
      environment: this.cfg.environment,
      breadcrumbs: [...this.crumbs],
      ...e,
    });
    this.breadcrumb({ type: "log", message: e.errorType ? `${e.errorType}: ${e.message}` : e.message, level: e.level });
    if (this.queue.length >= 10) this.flush();
    else if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_MS);
    return true;
  }

  flush(useBeacon = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const endpoint = this.cfg.endpoint;
    if (!endpoint) return;
    while (this.queue.length) {
      const body = JSON.stringify({ key: this.cfg.key, events: this.queue.splice(0, 50) });
      // text/plain keeps the cross-origin request "simple": no CORS preflight, works with sendBeacon.
      if (useBeacon && navigator.sendBeacon?.(endpoint, new Blob([body], { type: "text/plain" }))) continue;
      const send = this.originalFetch ?? fetch;
      send(endpoint, { method: "POST", headers: { "content-type": "text/plain" }, body, keepalive: true }).catch(() => {});
    }
  }

  private onError(ev: Event) {
    // Resource that failed to load (<img>, <script>, <link>, <video>, <audio>, <source>)
    const target = ev.target;
    if (target && target !== window && target instanceof Element) {
      const src = target.getAttribute("src") ?? target.getAttribute("href") ?? "";
      this.push({
        level: "warn",
        errorType: "ResourceError",
        message: `Chargement impossible : <${target.tagName.toLowerCase()}> ${src}`.slice(0, 500),
        component: target.closest("[data-kafe-component]")?.getAttribute("data-kafe-component") ?? "serveur web",
        url: src ? new URL(src, location.href).href : undefined,
      });
      return;
    }
    const e = ev as ErrorEvent;
    const err = e.error instanceof Error ? e.error : e.message ? new Error(e.message) : null;
    if (!err) return;
    // React may surface a crash both here and in an error boundary. Wait a moment: if a boundary reports it
    // (with the precise component name and a code shown to the visitor), this generic report is dropped.
    const key = `${err.name}:${err.message}`;
    setTimeout(() => {
      if (Date.now() - (this.claimed.get(key) ?? 0) < 60_000) return;
      this.capture(err, e.error ? {} : { context: { fichier: e.filename, ligne: e.lineno } });
    }, 1000);
  }

  private onContextLost(ev: Event) {
    const canvas = ev.target instanceof Element ? ev.target : null;
    const component = canvas?.closest("[data-kafe-component]")?.getAttribute("data-kafe-component") ?? this.cfg.defaultComponent;
    const err = new Error("Contexte WebGL perdu : la carte graphique a interrompu la scène 3D");
    err.name = "WebGLContextLost";
    this.capture(err, {
      component,
      context: { memoire: (navigator as Navigator & { deviceMemory?: number }).deviceMemory, coeurs: navigator.hardwareConcurrency },
    });
  }

  private onClick(ev: MouseEvent) {
    const el = ev.target instanceof Element ? ev.target.closest("button, a, [role=button], input, select, summary, [data-kafe-label]") : null;
    if (!el) return;
    const raw = el instanceof HTMLElement ? el.innerText : (el.textContent ?? "");
    const text = (raw.split("\n").find((l) => l.trim()) ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    const label = el.getAttribute("data-kafe-label") ?? el.getAttribute("aria-label") ?? (text || el.tagName.toLowerCase());
    const comp = el.closest("[data-kafe-component]")?.getAttribute("data-kafe-component");
    if (comp) this.lastClickComponent = { name: comp, at: Date.now() };
    this.breadcrumb({ type: "click", message: `Clic sur « ${label} »`, data: comp ? { composant: comp } : undefined });
  }

  private patchFetch() {
    const original = window.fetch.bind(window);
    this.originalFetch = original;
    const endpoint = new URL(this.cfg.endpoint!, location.href).href;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const abs = new URL(url, location.href);
      if (abs.origin !== location.origin || abs.href === endpoint) return original(input, init);

      const requestId = shortId(12);
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      headers.set(REQUEST_ID_HEADER, requestId);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const started = performance.now();
      const path = abs.pathname;
      try {
        const res = await original(input, { ...init, headers });
        const ms = Math.round(performance.now() - started);
        // Static hosts with an SPA fallback answer a missing file (model, texture, JSON) with index.html and status 200.
        const wantsFile = /\.(glb|gltf|bin|drc|ktx2|hdr|exr|png|jpe?g|webp|avif|svg|json|mp3|ogg|wav|mp4|webm|wasm)$/i.test(path);
        const htmlInstead = res.ok && wantsFile && (res.headers.get("content-type") ?? "").includes("text/html");
        const failed = res.status >= 400 || htmlInstead;
        if (failed) this.lastFailedRequest = { id: requestId, at: Date.now() };
        this.breadcrumb({
          type: "fetch",
          message: `${method} ${path} → ${res.status} (${ms} ms)`,
          level: res.status >= 500 ? "error" : failed ? "warn" : undefined,
          data: { method, path, status: res.status, ms, requestId },
        });
        if (failed) {
          // The web server (or API) reported a problem: recorded on its own, linked to what follows by the request ID.
          this.push({
            level: res.status >= 500 ? "error" : "warn",
            errorType: htmlInstead ? "FichierIntrouvable" : `HTTP ${res.status}`,
            message: htmlInstead
              ? `${method} ${path} → ${res.status}, mais page HTML reçue à la place du fichier (fichier absent, repli SPA)`
              : `${method} ${path} → ${res.status} ${res.statusText}`.trim(),
            component: path.startsWith("/api/") ? path.slice(1).split("/").slice(0, 2).join("/") : "serveur web",
            method,
            statusCode: res.status,
            durationMs: ms,
            requestId,
            url: abs.href,
          });
        }
        return res;
      } catch (e) {
        this.lastFailedRequest = { id: requestId, at: Date.now() };
        this.breadcrumb({ type: "fetch", message: `${method} ${path} → échec réseau`, level: "error", data: { method, path, requestId } });
        throw e;
      }
    };
  }

  private patchConsole() {
    for (const level of ["warn", "error"] as const) {
      const original = console[level].bind(console);
      console[level] = (...args: unknown[]) => {
        const text = args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : safeJson(a))).join(" ");
        this.breadcrumb({ type: "console", message: text.slice(0, 300), level });
        original(...args);
      };
    }
  }

  private watchSlowResources() {
    if (typeof PerformanceObserver === "undefined") return;
    try {
      new PerformanceObserver((list) => {
        for (const r of list.getEntries() as PerformanceResourceTiming[]) {
          if (r.duration < SLOW_RESOURCE_MS || r.name.startsWith(this.cfg.endpoint ?? "\0")) continue;
          const path = new URL(r.name).pathname;
          this.push({
            level: "warn",
            message: `Chargement lent : ${path} (${(r.duration / 1000).toFixed(1)} s)`,
            component: "serveur web",
            durationMs: Math.round(r.duration),
            url: r.name,
            context: { octets: r.transferSize || undefined, type: r.initiatorType, seuilMs: SLOW_RESOURCE_MS },
          });
        }
      }).observe({ type: "resource", buffered: true });
    } catch {
      /* old browser */
    }
  }
}

export const kafe = new Kafe();
export const initKafe = (cfg: KafeConfig) => kafe.init(cfg);

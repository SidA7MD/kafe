const SECRET_KEY = /pass(word)?|pwd|token|secret|authorization|cookie|api[-_]?key|iban|card|cvv|session/i;
const EMAIL = /([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const BEARER = /bearer\s+[a-z0-9._-]+/gi;
const CARD = /\b(?:\d[ -]?){13,19}\b/g;

export const FILTERED = "[filtré]";

/** Masks emails, bearer tokens and card-like numbers inside free text. */
export function scrubText(input: string): string {
  return input
    .replace(EMAIL, (_m, first: string, domain: string) => `${first}***@${domain}`)
    .replace(BEARER, `Bearer ${FILTERED}`)
    .replace(CARD, FILTERED);
}

/** Deep-copies a value, replacing secret-looking keys and masking text. */
export function scrub<T>(value: T, depth = 0): T {
  if (depth > 6) return FILTERED as T;
  if (typeof value === "string") return scrubText(value) as T;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) ? FILTERED : scrub(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

/** Strips query-string secrets from a URL. */
export function scrubUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const u = new URL(url, "http://x");
    for (const key of [...u.searchParams.keys()]) {
      if (SECRET_KEY.test(key)) u.searchParams.set(key, FILTERED);
    }
    const s = u.toString();
    return url.startsWith("http") ? s : s.replace("http://x", "");
  } catch {
    return scrubText(url);
  }
}

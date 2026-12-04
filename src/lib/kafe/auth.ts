export const SESSION_COOKIE = "kafe_session";

/** Session token = SHA-256(password:salt). Web Crypto so it runs in the proxy too. */
export async function expectedToken(): Promise<string | null> {
  const pwd = process.env.KAFE_ADMIN_PASSWORD;
  if (!pwd) return null; // auth disabled
  const data = new TextEncoder().encode(`${pwd}:${process.env.KAFE_SALT ?? "kafe"}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

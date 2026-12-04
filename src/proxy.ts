import { NextResponse, type NextRequest } from "next/server";
import { expectedToken, SESSION_COOKIE } from "./lib/kafe/auth";

// Protects the Kafé console and its API. The ingest endpoint stays public (key-checked).
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/kafe/login" || pathname === "/api/kafe/ingest" || pathname.startsWith("/api/kafe/cron")) {
    return NextResponse.next();
  }
  const token = await expectedToken();
  if (!token || req.cookies.get(SESSION_COOKIE)?.value === token) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const url = new URL("/kafe/login", req.url);
  url.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/kafe/:path*", "/api/kafe/:path*"] };

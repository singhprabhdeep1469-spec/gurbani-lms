import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, negotiateLocale } from "@/i18n";

const SIGNED_IN_AREAS = ["/dashboard", "/admin", "/teach", "/account", "/review", "/sehaj-paath", "/practice", "/welcome", "/certificates"];
const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * 1. Language: URLs carry no language prefix. The interface language comes from the `lang`
 *    cookie (else the browser's Accept-Language) and the request is rewritten to /en/… or /pa/….
 *    A shared link like /pa/courses sets the cookie and redirects to /courses.
 * 2. Optimistic sign-in check for signed-in areas. Real authorization happens on the server
 *    in requireUser()/requirePermission().
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (isLocale(first)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(first.length + 1) || "/";
    const res = NextResponse.redirect(url);
    res.cookies.set(LOCALE_COOKIE, first, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
    return res;
  }

  if (SIGNED_IN_AREAS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !getSessionCookie(request)) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie) ? cookie : negotiateLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  const res = NextResponse.rewrite(url);
  res.headers.set("Vary", "Cookie, Accept-Language");
  return res;
}

export const config = {
  // Everything except API routes, Next internals and files with an extension (sw.js, icons…).
  matcher: ["/((?!api/|_next/|.*\\.[a-z0-9]+$).*)"],
};

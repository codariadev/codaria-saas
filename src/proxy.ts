import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  RECEPTIONIST_COOKIE,
  SESSION_COOKIE,
  decodeSessionToken,
  isReceptionistTokenFor,
} from "@/lib/session";
import { isReceptionistRouteAllowed } from "@/lib/receptionist";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = decodeSessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isLoggedIn = Boolean(session);

  if (!isLoggedIn && pathname.startsWith("/dashboard")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (
    isLoggedIn &&
    session &&
    request.method === "POST" &&
    pathname.startsWith("/dashboard") &&
    !isReceptionistRouteAllowed(pathname) &&
    isReceptionistTokenFor(
      request.cookies.get(RECEPTIONIST_COOKIE)?.value,
      session.userId,
      session.tenantId,
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Esta ação não está disponível no modo recepcionista. Peça ao dono para sair do modo com a senha dele.",
      },
      { status: 403 },
    );
  }

  if (isLoggedIn && (pathname === "/login" || pathname === "/login/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};
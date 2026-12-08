import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { BACKEND_URL, COOKIE } from "@/lib/session";

const intl = createIntlMiddleware(routing);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Investor portal + admin: login/role protection. The backend is the one that verifies the session.
  if (pathname.startsWith("/portal") || pathname.startsWith("/admin")) {
    const deny = () => NextResponse.redirect(new URL("/login", req.url));
    const token = req.cookies.get(COOKIE)?.value;
    if (!token) return deny();

    let role: string | undefined;
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/me`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
      if (res.status === 401) return deny();
      if (!res.ok) throw new Error(String(res.status));
      role = (await res.json()).user?.role;
    } catch {
      return new NextResponse("The service is temporarily unavailable. Please try again shortly.", { status: 503 });
    }
    if (!role) return deny();
    if (pathname.startsWith("/admin") && role === "investor") return NextResponse.redirect(new URL("/portal", req.url));
    if (pathname.startsWith("/portal") && role !== "investor") return NextResponse.redirect(new URL("/admin", req.url));

    const headers = new Headers(req.headers);
    headers.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers } });
  }

  // Public website (English at "/", Bangla at "/bn").
  return intl(req);
}

export const config = {
  matcher: [
    "/portal/:path*",
    "/admin/:path*",
    // Public site: skip the app's own routes, API, Next internals and any file with an extension.
    "/((?!api|_next|_vercel|login|setup|files|photos|stream|portal|admin|.*\\..*).*)",
  ],
};

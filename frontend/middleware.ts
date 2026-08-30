import { NextRequest, NextResponse } from "next/server";

/**
 * Garde de routage par rôle (cahier des charges §26).
 * Ceci est une protection d'UX (redirection), pas une frontière de sécurité :
 * chaque endpoint FastAPI revérifie le rôle et la propriété des ressources.
 */
const ROLE_PREFIXES: Record<string, string> = {
  admin: "/admin",
  proprietaire: "/proprietaire",
  locataire: "/locataire",
};

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = Object.entries(ROLE_PREFIXES).find(([, prefix]) => pathname.startsWith(prefix));
  if (!match) return NextResponse.next();

  const [requiredRole] = match;
  const token = request.cookies.get("kaizen_token")?.value;
  const role = request.cookies.get("kaizen_role")?.value;

  if (!token || !role) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    return NextResponse.redirect(url);
  }

  if (role !== requiredRole) {
    const url = request.nextUrl.clone();
    url.pathname = ROLE_PREFIXES[role] ?? "/connexion";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/proprietaire/:path*", "/locataire/:path*"],
};

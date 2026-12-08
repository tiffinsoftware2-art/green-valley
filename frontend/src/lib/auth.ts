import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import { COOKIE, SESSION_SECONDS } from "@/lib/session";

export type Role = "investor" | "staff" | "admin";
export type User = {
  id: string; email: string; name: string; mobile: string | null; role: Role;
  active: boolean; must_change_password: boolean; created_at: string;
};

/** Stores the token issued by the backend in an httpOnly cookie on this site. */
export async function startSession(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_SECONDS,
  });
}
export async function endSession() { (await cookies()).delete(COOKIE); }

/** The signed-in user according to the backend (once per request), or null. */
export const getUser = cache(async (): Promise<User | null> => {
  if (!(await cookies()).get(COOKIE)?.value) return null;
  const { status, data } = await api<{ user?: User }>("/api/auth/me");
  return status === 200 && data.user ? data.user : null;
});

export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect(u.role === "investor" ? "/portal" : "/admin");
  if (u.must_change_password && u.role === "investor") {
    const path = (await headers()).get("x-pathname") ?? "";
    if (path !== "/portal/account") redirect("/portal/account?force=1");
  }
  return u;
}

/** Whether any account exists yet (decides between /setup and /login). */
export async function hasUsers(): Promise<boolean> {
  const { data } = await api<{ hasUsers: boolean }>("/api/auth/status");
  return !!data.hasUsers;
}

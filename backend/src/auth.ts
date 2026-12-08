import type { NextFunction, Request, Response } from "express";
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { COOKIE, SESSION_SECONDS, authSecret } from "./config";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export type Role = "investor" | "staff" | "admin";
export type User = {
  id: string; email: string; name: string; mobile: string | null; role: Role;
  active: boolean; must_change_password: boolean; created_at: string;
};

// ---- passwords ----
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(pw, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

// Password hashes live in their own table so they are never loaded with ordinary user reads.
export async function getPasswordHash(userId: string): Promise<string | null> {
  return (await db.find("credentials", { user_id: userId }))?.password_hash ?? null;
}
export async function setPassword(userId: string, plain: string) {
  const password_hash = await hashPassword(plain);
  const existing = await db.find("credentials", { user_id: userId });
  if (existing) await db.update("credentials", existing.id, { password_hash });
  else await db.insert("credentials", { user_id: userId, password_hash });
}

export function generateTempPassword() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const b = randomBytes(12);
  return Array.from(b, (x) => chars[x % chars.length]).join("");
}

// ---- session tokens (JWT) ----
export async function signSession(u: { id: string; role: Role; name: string }) {
  return new SignJWT({ role: u.role, name: u.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(authSecret());
}

async function verifySession(token?: string): Promise<{ sub: string; role: Role } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    return { sub: String(payload.sub), role: payload.role as Role };
  } catch {
    return null;
  }
}

/** The token from `Authorization: Bearer …` (frontend server) or the session cookie (browser: files, streams). */
function tokenFrom(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
  const cookie = req.headers.cookie;
  if (!cookie) return undefined;
  for (const part of cookie.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === COOKIE) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return undefined; }
    }
  }
  return undefined;
}

/** The signed-in user, re-read from the database so disabled users lose access immediately. */
export async function getUser(req: Request): Promise<User | null> {
  const s = await verifySession(tokenFrom(req));
  if (!s) return null;
  const row = await db.get("users", s.sub);
  if (!row || !row.active) return null;
  return row as User;
}

// ---- Express middleware ----
declare module "express-serve-static-core" {
  interface Request { user?: User }
}

/** Requires a signed-in user (optionally with one of `roles`). Responds 401/403 otherwise. */
export function requireAuth(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const u = await getUser(req);
      if (!u) return void res.status(401).json({ ok: false, message: "Not signed in." });
      if (roles.length && !roles.includes(u.role)) return void res.status(403).json({ ok: false, message: "Not allowed." });
      req.user = u;
      next();
    } catch (err) {
      next(err);
    }
  };
}

// ---- login throttling (in-memory: per server instance) ----
const attempts = new Map<string, { n: number; reset: number }>();
export function throttled(key: string, max = 5, windowMs = 15 * 60_000) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) { attempts.set(key, { n: 1, reset: now + windowMs }); return false; }
  a.n++;
  return a.n > max;
}
export function clearThrottle(key: string) { attempts.delete(key); }

// ---- first-run setup: the very first account becomes the admin ----
export async function hasUsers() { return (await db.count("users")) > 0; }

export async function createFirstAdmin(name: string, email: string, password: string): Promise<User | null> {
  const row = await db.insertIfEmpty("users", { email, name, mobile: null, role: "admin", active: true, must_change_password: false });
  if (!row) return null;
  await setPassword(row.id, password);
  return row as User;
}

// ---- admin account from the server's settings (ADMIN_EMAIL / ADMIN_PASSWORD in backend/.env) ----
/**
 * If ADMIN_EMAIL and ADMIN_PASSWORD are set, make sure that account exists, is an enabled admin and uses that password.
 * Runs at every start, so the server's .env is the source of truth: a password changed in the app is put back on the
 * next restart or deploy. The values live only on the server, never in the code.
 */
export async function syncAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  if (password.length < 8) {
    console.warn("[backend] ADMIN_PASSWORD is shorter than 8 characters; admin account left unchanged.");
    return;
  }

  let id: string;
  const existing = await db.find("users", { email });
  if (existing) {
    id = existing.id;
    await db.update("users", id, { role: "admin", active: true, must_change_password: false });
  } else {
    const name = process.env.ADMIN_NAME?.trim() || "Admin";
    id = (await db.insert("users", { email, name, mobile: null, role: "admin", active: true, must_change_password: false })).id;
  }
  await setPassword(id, password);
  console.log(`[backend] admin account ${email} set from ADMIN_EMAIL / ADMIN_PASSWORD`);
}

export async function seedDemoData() {
  const inv = await db.insert("users", {
    email: "demo@example.com", name: "Demo Investor", mobile: "01700000000", role: "investor", active: true, must_change_password: false,
  });
  await setPassword(inv.id, "Demo12345!");
  await db.insert("investments", { user_id: inv.id, category: "Cattle", amount_bdt: 1000000, distributions_bdt: 0, stage: "Production", next_review: "2026-12-15", status: "active" });
  await db.insert("project_updates", { title: "Trishal Green Valley in a Minute", body: "A one-minute look at Trishal Green Valley.", progress_pct: 72, published: true });
}

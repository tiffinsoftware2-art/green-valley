import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const IS_PROD = process.env.NODE_ENV === "production";
export const PORT = Number(process.env.PORT) || 4000;
export const HOST = process.env.HOST || "127.0.0.1";

/** Public address of the frontend site (used in e-mailed login links when the frontend does not send one). */
export const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");

/** Everything the backend stores: database, uploads, session secret. */
export const DATA_DIR = path.join(process.cwd(), "data");

/** Name of the session cookie. The frontend sets it; the backend also reads it (files and streams are opened by the browser). */
export const COOKIE = "tgv_session";
export const SESSION_SECONDS = 60 * 60 * 8;

let secretCache: Uint8Array | null = null;
/** AUTH_SECRET, or a random one generated once into data/.auth-secret. */
export function authSecret(): Uint8Array {
  if (secretCache) return secretCache;
  let s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    const file = path.join(DATA_DIR, ".auth-secret");
    try { s = fs.readFileSync(file, "utf8").trim(); } catch { s = ""; }
    if (s.length < 32) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      s = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(file, s, { mode: 0o600 });
    }
  }
  secretCache = new TextEncoder().encode(s);
  return secretCache;
}

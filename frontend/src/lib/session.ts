/** Session cookie, set by this frontend after the backend issues a token. The backend also reads it (files/streams). */
export const COOKIE = "tgv_session";
export const SESSION_SECONDS = 60 * 60 * 8;

/** Where the backend API lives. Server-side only (set BACKEND_URL; default is the local dev backend). */
export const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");

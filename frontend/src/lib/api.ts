import "server-only";
import { cookies, headers } from "next/headers";
import { BACKEND_URL, COOKIE } from "@/lib/session";

export type Row = Record<string, any>;
export type ApiResult<T = any> = { status: number; data: T };

type Opts = { method?: string; json?: unknown; form?: FormData };

/** Calls the backend as the signed-in visitor (their session token is forwarded). Never throws on HTTP errors. */
export async function api<T = any>(path: string, opts: Opts = {}): Promise<ApiResult<T>> {
  const h: Record<string, string> = {};
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) h.authorization = `Bearer ${token}`;
  const fwd = (await headers()).get("x-forwarded-for");
  if (fwd) h["x-forwarded-for"] = fwd; // so the backend's rate limits see the visitor, not this server
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.json !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(opts.json); }
  return send<T>(path, { method: opts.method ?? (body ? "POST" : "GET"), headers: h, body });
}

/** Like api(), but returns the response data and throws unless it was successful. For read-only page data. */
export async function apiGet<T = any>(path: string): Promise<T> {
  const { status, data } = await api<T>(path);
  if (status < 200 || status >= 300) throw new Error(`Backend ${path} responded ${status}`);
  return data;
}

/** Backend call with no cookies/headers (public data only), so the page does not become request-specific. */
export async function publicGet<T = any>(path: string): Promise<T> {
  const { status, data } = await send<T>(path, { method: "GET", headers: {} });
  if (status < 200 || status >= 300) throw new Error(`Backend ${path} responded ${status}`);
  return data;
}

async function send<T>(path: string, init: { method: string; headers: Record<string, string>; body?: BodyInit }): Promise<ApiResult<T>> {
  const res = await fetch(`${BACKEND_URL}${path}`, { ...init, cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

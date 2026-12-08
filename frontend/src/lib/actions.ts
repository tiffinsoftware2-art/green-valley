import "server-only";
import { redirect } from "next/navigation";
import { api, type ApiResult } from "@/lib/api";

export type FormState = { ok: boolean; message: string; email?: string };

/** FormData as a plain object (files skipped), ready to send to the backend as JSON. */
export const fields = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** Turns a backend reply into the state shown under a form. A lost session sends the user to /login. */
export function toState(res: ApiResult): FormState {
  if (res.status === 401) redirect("/login");
  if (res.status === 403) return { ok: false, message: "You are not allowed to do that." };
  return { ok: !!res.data?.ok, message: String(res.data?.message ?? (res.data?.ok ? "Done." : "Something went wrong.")) };
}

/** Runs a backend call; a backend that cannot be reached becomes a form error instead of a crash. */
export async function callForm(run: () => Promise<ApiResult>): Promise<FormState> {
  let res: ApiResult;
  try { res = await run(); } catch (err) {
    console.error("[backend] request failed", err);
    return { ok: false, message: "The server is not reachable right now. Please try again shortly." };
  }
  return toState(res);
}

/** For buttons without a form message (toggle, delete…): a lost session sends the user to /login. */
export async function callQuiet(path: string, method: string, json?: unknown) {
  const res = await api(path, { method, json });
  if (res.status === 401) redirect("/login");
}

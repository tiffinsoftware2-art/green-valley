"use server";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import { endSession, hasUsers, startSession } from "@/lib/auth";
import { callForm, fields, type FormState } from "@/lib/actions";

export type { FormState };

export async function login(_p: FormState, fd: FormData): Promise<FormState> {
  const rawEmail = String(fd.get("email") ?? "");
  let res;
  try {
    res = await api("/api/auth/login", { json: { email: rawEmail, password: String(fd.get("password") ?? "") } });
  } catch (err) {
    console.error("[login] backend unreachable", err);
    return { ok: false, message: "The server is not reachable right now. Please try again shortly.", email: rawEmail };
  }
  const d = res.data;
  if (d?.setup) redirect("/setup");
  if (!d?.ok || !d.token) return { ok: false, message: String(d?.message ?? "Incorrect email or password."), email: rawEmail };

  await startSession(d.token);
  redirect(d.role === "investor" ? (d.must_change_password ? "/portal/account?force=1" : "/portal") : "/admin");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function changePassword(_p: FormState, fd: FormData): Promise<FormState> {
  return callForm(() => api("/api/auth/change-password", { json: fields(fd) }));
}

export async function setupAdmin(_p: FormState, fd: FormData): Promise<FormState> {
  if (await hasUsers()) redirect("/login");
  const email = String(fd.get("email") ?? "");
  let res;
  try { res = await api("/api/auth/setup", { json: fields(fd) }); } catch (err) {
    console.error("[setup] backend unreachable", err);
    return { ok: false, message: "The server is not reachable right now. Please try again shortly.", email };
  }
  const d = res.data;
  if (d?.alreadySetUp) redirect("/login");
  if (!d?.ok || !d.token) return { ok: false, message: String(d?.message ?? "Could not create the account."), email };
  await startSession(d.token);
  redirect("/admin");
}

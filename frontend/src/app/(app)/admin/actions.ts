"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { api } from "@/lib/api";
import { callForm, callQuiet, fields, type FormState } from "@/lib/actions";
import { site } from "@/data/content";

const id = (fd: FormData) => encodeURIComponent(String(fd.get("id") ?? ""));

/** The address the admin is using right now, so the e-mailed login link works locally and in production. */
async function loginUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}/login` : `${site.url}/login`;
}

/** Runs a form action against the backend, then refreshes the pages that show the data. */
async function run(call: () => ReturnType<typeof api>, paths: string[]): Promise<FormState> {
  const state = await callForm(call);
  if (state.ok) for (const p of paths) revalidatePath(p);
  return state;
}

// ---- staff + admin ----
export async function setVisitStatus(fd: FormData) {
  await callQuiet(`/api/admin/visits/${id(fd)}`, "PATCH", { status: String(fd.get("status") ?? "") });
  revalidatePath("/admin");
}

export async function postUpdate(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api("/api/admin/updates", { json: fields(fd) }), ["/admin/updates", "/portal/updates", "/"]);
}
export async function togglePublish(fd: FormData) {
  await callQuiet(`/api/admin/updates/${id(fd)}/toggle`, "POST");
  revalidatePath("/admin/updates"); revalidatePath("/portal/updates"); revalidatePath("/");
}
export async function deleteUpdate(fd: FormData) {
  await callQuiet(`/api/admin/updates/${id(fd)}`, "DELETE");
  revalidatePath("/admin/updates"); revalidatePath("/portal/updates"); revalidatePath("/");
}

export async function replyTicket(fd: FormData) {
  await callQuiet(`/api/admin/tickets/${id(fd)}/reply`, "POST", fields(fd));
  revalidatePath("/admin/tickets"); revalidatePath("/portal/support");
}

// ---- admin only ----
export async function createInvestor(_p: FormState, fd: FormData): Promise<FormState> {
  return run(async () => api("/api/admin/investors", { json: { ...fields(fd), loginUrl: await loginUrl() } }), ["/admin/investors"]);
}

export async function toggleActive(fd: FormData) {
  await callQuiet(`/api/admin/users/${id(fd)}/toggle-active`, "POST");
  revalidatePath("/admin/investors");
}

/** Permanently deletes an investor (login, investments, tickets, personal documents). Shared documents are kept. */
export async function deleteInvestor(fd: FormData) {
  await callQuiet(`/api/admin/investors/${id(fd)}`, "DELETE");
  revalidatePath("/admin/investors"); revalidatePath("/admin/documents"); revalidatePath("/admin/tickets"); revalidatePath("/admin");
}

export async function resetPassword(_p: FormState, fd: FormData): Promise<FormState> {
  return callForm(async () => api(`/api/admin/users/${id(fd)}/reset-password`, { json: { ...fields(fd), loginUrl: await loginUrl() } }));
}

export async function createInvestment(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api("/api/admin/investments", { json: fields(fd) }), ["/admin/investors", "/portal", "/portal/investment"]);
}
export async function updateInvestment(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api(`/api/admin/investments/${id(fd)}`, { method: "PATCH", json: fields(fd) }), ["/admin/investors", "/portal", "/portal/investment"]);
}

// ---- documents & reports (staff + admin) ----
export async function uploadDocument(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api("/api/admin/documents", { form: fd }), ["/admin/documents", "/portal/reports", "/portal/documents"]);
}
export async function deleteDocument(fd: FormData) {
  await callQuiet(`/api/admin/documents/${id(fd)}`, "DELETE");
  revalidatePath("/admin/documents"); revalidatePath("/portal/reports"); revalidatePath("/portal/documents");
}

// ---- public video + cameras (admin only) ----
export async function savePublicVideo(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api("/api/admin/settings/public-video", { method: "PUT", json: fields(fd) }), ["/"]);
}
export async function createCamera(_p: FormState, fd: FormData): Promise<FormState> {
  return run(() => api("/api/admin/cameras", { json: fields(fd) }), ["/admin/live", "/portal/live"]);
}
export async function toggleCamera(fd: FormData) {
  await callQuiet(`/api/admin/cameras/${id(fd)}/toggle`, "POST");
  revalidatePath("/admin/live"); revalidatePath("/portal/live");
}
export async function deleteCamera(fd: FormData) {
  await callQuiet(`/api/admin/cameras/${id(fd)}`, "DELETE");
  revalidatePath("/admin/live"); revalidatePath("/portal/live");
}
